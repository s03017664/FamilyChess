/* ============================================================================
 * 親子棋館 v4.1.0 — 2.5D Console-Grade Renderers for 5 Solo Classic Games
 * 1. 💣 經典踩地雷  2. 🃏 經典紙牌接龍  3. 🔢 經典數獨
 * 4. 🧊 2048 寶石方塊  5. 🧩 滑塊拼圖／三國華容道
 * ============================================================================ */
(function (FCS) {
  'use strict';

  const { FONT_STACK, drawRoundedRect, getAsset, drawCoverImage } = FCS;
  const S = FCS.solo;

  let hitZones = {};

  const MINE_NUM_COLORS = {
    1: '#38bdf8', 2: '#4ade80', 3: '#f87171', 4: '#a78bfa',
    5: '#fb923c', 6: '#2dd4bf', 7: '#e2e8f0', 8: '#94a3b8'
  };

  /* ==================== 1. 💣 經典踩地雷 RENDERER ==================== */
  function drawSoloMineBoard(ctx, st, now, env) {
    const W = env.width, H = env.height;
    const tac = getAsset('board_tactical');
    if (tac) {
      drawCoverImage(ctx, tac, 0, 0, W, H, 1);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.fillRect(0, 0, W, H);
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, W, H);
    }

    const pad = 10;
    const availW = W - pad * 2, availH = H - pad * 2;
    const minCell = st.cols >= 16 ? Math.max(24, Math.min(34, availW / 12)) : 32;
    const fitCell = Math.min(availW / st.cols, availH / st.rows);
    const cell = Math.max(fitCell, st.cols > 16 ? minCell : fitCell) * (st.zoom || 1);
    const boardW = cell * st.cols, boardH = cell * st.rows;

    // Clamp pan so board stays centered when smaller than canvas, or scrollable when wider (16×30 Expert!)
    const maxPanX = Math.max(0, (boardW - availW) / 2 + 6);
    const maxPanY = Math.max(0, (boardH - availH) / 2 + 6);
    st.panX = Math.max(-maxPanX, Math.min(maxPanX, st.panX || 0));
    st.panY = Math.max(-maxPanY, Math.min(maxPanY, st.panY || 0));

    const gx = (W - boardW) / 2 + st.panX;
    const gy = (H - boardH) / 2 + st.panY;
    hitZones.solomine = { gx, gy, cell, cols: st.cols, rows: st.rows, canPan: maxPanX > 2 || maxPanY > 2 };

    ctx.save();
    drawRoundedRect(ctx, pad - 2, pad - 2, availW + 4, availH + 4, 10);
    ctx.clip();

    const pulse = 0.6 + 0.4 * Math.sin(now * 0.009);
    const hint = (FCS.hintMove && FCS.hintMove.game === 'solomine') ? FCS.hintMove : null;

    for (let r = 0; r < st.rows; r++) {
      const y = gy + r * cell;
      if (y + cell < 0 || y > H) continue;
      for (let c = 0; c < st.cols; c++) {
        const x = gx + c * cell;
        if (x + cell < 0 || x > W) continue;
        const inset = Math.max(1, cell * 0.045);
        const cw = cell - inset * 2;
        const rad = Math.max(3, Math.min(7, cw * 0.18));
        const rev = st.revealed[r][c];
        const flag = st.flagged[r][c];
        const isMine = st.mines[r][c];
        const showMineOnLose = st.gameOver && !st.won && isMine;

        if (!rev && !showMineOnLose) {
          // 3D Beveled Metallic Detector Tile
          ctx.fillStyle = 'rgba(0,0,0,0.42)';
          drawRoundedRect(ctx, x + inset + 1, y + inset + 1.8, cw, cw, rad); ctx.fill();
          const tg = ctx.createLinearGradient(x, y, x + cw, y + cw);
          tg.addColorStop(0, (r + c) % 2 === 0 ? '#78899f' : '#65778f');
          tg.addColorStop(1, (r + c) % 2 === 0 ? '#3a4a60' : '#303f54');
          ctx.fillStyle = tg;
          drawRoundedRect(ctx, x + inset, y + inset, cw, cw, rad); ctx.fill();
          ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)'; ctx.lineWidth = 1.2; ctx.stroke();

          if (flag) {
            ctx.font = `900 ${Math.max(12, Math.floor(cw * 0.56))}px ${FONT_STACK}`;
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText('🚩', x + cell / 2, y + cell / 2 + 1);
          }
        } else if (isMine) {
          const isBoom = st.explodedAt && st.explodedAt.c === c && st.explodedAt.r === r;
          ctx.fillStyle = isBoom ? '#dc2626' : '#450a0a';
          drawRoundedRect(ctx, x + inset, y + inset, cw, cw, rad); ctx.fill();
          ctx.strokeStyle = isBoom ? '#fde047' : '#f87171'; ctx.lineWidth = 1.8; ctx.stroke();
          ctx.font = `900 ${Math.max(12, Math.floor(cw * 0.58))}px ${FONT_STACK}`;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(isBoom ? '💥' : '💣', x + cell / 2, y + cell / 2 + 1);
        } else {
          // Revealed safe recessed slate cell
          ctx.fillStyle = (r + c) % 2 === 0 ? 'rgba(24, 34, 52, 0.92)' : 'rgba(18, 27, 43, 0.92)';
          drawRoundedRect(ctx, x + inset, y + inset, cw, cw, rad); ctx.fill();
          ctx.strokeStyle = 'rgba(71, 85, 105, 0.45)'; ctx.lineWidth = 1; ctx.stroke();

          const num = st.adj[r][c];
          if (num > 0) {
            ctx.fillStyle = MINE_NUM_COLORS[num] || '#f8fafc';
            ctx.font = `900 ${Math.max(12, Math.floor(cw * 0.58))}px ${FONT_STACK}`;
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(String(num), x + cell / 2, y + cell / 2 + 1);
          }
        }

        if (hint && hint.c === c && hint.r === r) {
          ctx.strokeStyle = hint.action === 'flag' ? `rgba(250,204,21,${pulse})` : `rgba(34,211,238,${pulse})`;
          ctx.lineWidth = 3;
          drawRoundedRect(ctx, x + inset - 1, y + inset - 1, cw + 2, cw + 2, rad + 1); ctx.stroke();
        }
      }
    }
    ctx.restore();

    if (maxPanX > 4) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      drawRoundedRect(ctx, W / 2 - 66, H - 22, 132, 16, 8); ctx.fill();
      ctx.fillStyle = '#fde68a'; ctx.font = `800 9.5px ${FONT_STACK}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('↔ 雙指/拖曳平移超大雷區', W / 2, H - 14);
    }
  }

  /* ==================== 2. 🃏 經典紙牌接龍 (KLONDIKE) RENDERER ==================== */
  function drawPlayingCard(ctx, x, y, w, h, card, opts = {}) {
    const { selected = false, hint = false } = opts;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    drawRoundedRect(ctx, x + 1.5, y + 3, w, h, 7); ctx.fill();

    if (!card.faceUp) {
      drawRoundedRect(ctx, x, y, w, h, 7);
      const bg = ctx.createLinearGradient(x, y, x + w, y + h);
      bg.addColorStop(0, '#1d4ed8'); bg.addColorStop(1, '#1e3a8a');
      ctx.fillStyle = bg; ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.8; ctx.stroke();
      drawRoundedRect(ctx, x + 3.5, y + 3.5, w - 7, h - 7, 4.5);
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.restore();
      return;
    }

    drawRoundedRect(ctx, x, y, w, h, 7);
    const cg = ctx.createLinearGradient(x, y, x, y + h);
    cg.addColorStop(0, '#ffffff'); cg.addColorStop(1, '#f1ece1');
    ctx.fillStyle = cg; ctx.fill();
    ctx.strokeStyle = hint ? '#22d3ee' : (selected ? '#f59e0b' : '#cbd5e1');
    ctx.lineWidth = (hint || selected) ? 2.8 : 1.2; ctx.stroke();

    const col = card.red ? '#dc2626' : '#0f172a';
    const rStr = S.SOL_RANKS[card.rank];
    const sSym = S.SOL_SUIT_SYM[card.suit];

    ctx.fillStyle = col;
    ctx.font = `900 ${Math.max(10, Math.floor(w * 0.28))}px ${FONT_STACK}`;
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(rStr, x + 3.5, y + 2.5);
    ctx.textAlign = 'right';
    ctx.fillText(sSym, x + w - 3.5, y + 2.5);

    if (h >= 48) {
      ctx.font = `900 ${Math.max(16, Math.floor(w * 0.52))}px ${FONT_STACK}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(sSym, x + w / 2, y + h * 0.58);
    }
    ctx.restore();
  }

  function drawSolitaireBoard(ctx, st, now, env) {
    const W = env.width, H = env.height;
    const felt = getAsset('tex_felt_emerald');
    if (felt) {
      drawCoverImage(ctx, felt, 0, 0, W, H, 1);
      const vig = ctx.createRadialGradient(W * 0.5, H * 0.45, W * 0.1, W * 0.5, H * 0.5, Math.max(W, H) * 0.74);
      vig.addColorStop(0, 'rgba(0,0,0,0.04)'); vig.addColorStop(1, 'rgba(4, 24, 14, 0.5)');
      ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);
    } else {
      ctx.fillStyle = '#0d5a37'; ctx.fillRect(0, 0, W, H);
    }

    const padX = Math.max(8, W * 0.025), gap = Math.max(4, W * 0.014);
    const cw = Math.min(72, (W - padX * 2 - gap * 6) / 7);
    const ch = Math.floor(cw * 1.38);
    const totalW = cw * 7 + gap * 6;
    const ox = (W - totalW) / 2;
    const topY = 10;
    const tabY = topY + ch + 14;
    const hint = (FCS.hintMove && FCS.hintMove.game === 'solitaire') ? FCS.hintMove : null;

    hitZones.solitaire = { stock: null, waste: null, foundations: [], tableau: [] };

    // Stock (col 0)
    const stockX = ox;
    if (st.stock.length > 0) {
      drawPlayingCard(ctx, stockX, topY, cw, ch, { faceUp: false }, { hint: hint && hint.zone === 'stock' });
      ctx.fillStyle = 'rgba(15,23,42,0.82)'; drawRoundedRect(ctx, stockX + cw / 2 - 14, topY + ch / 2 - 9, 28, 18, 9); ctx.fill();
      ctx.fillStyle = '#fde047'; ctx.font = `900 10.5px ${FONT_STACK}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(st.stock.length), stockX + cw / 2, topY + ch / 2);
    } else {
      drawRoundedRect(ctx, stockX, topY, cw, ch, 7);
      ctx.strokeStyle = 'rgba(254, 243, 199, 0.45)'; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.fillStyle = 'rgba(254, 243, 199, 0.65)'; ctx.font = `900 18px ${FONT_STACK}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('🔄', stockX + cw / 2, topY + ch / 2);
    }
    hitZones.solitaire.stock = { x: stockX, y: topY, w: cw, h: ch };

    // Waste (col 1)
    const wasteX = ox + (cw + gap);
    drawRoundedRect(ctx, wasteX, topY, cw, ch, 7);
    ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 1.2; ctx.stroke();
    if (st.waste.length > 0) {
      const showN = Math.min(st.drawCount === 3 ? 3 : 1, st.waste.length);
      const startI = st.waste.length - showN;
      for (let i = startI; i < st.waste.length; i++) {
        const dx = (i - startI) * Math.min(12, cw * 0.22);
        const isTop = i === st.waste.length - 1;
        drawPlayingCard(ctx, wasteX + dx, topY, cw, ch, st.waste[i], {
          hint: isTop && hint && hint.zone === 'waste'
        });
        if (isTop) hitZones.solitaire.waste = { x: wasteX + dx, y: topY, w: cw, h: ch };
      }
    }

    // 4 Foundations (cols 3..6)
    const suitIcons = ['♠', '♥', '♣', '♦'];
    for (let f = 0; f < 4; f++) {
      const fx = ox + (3 + f) * (cw + gap);
      drawRoundedRect(ctx, fx, topY, cw, ch, 7);
      ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fill();
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.45)'; ctx.lineWidth = 1.5; ctx.stroke();
      const pile = st.foundations[f];
      if (pile.length > 0) {
        drawPlayingCard(ctx, fx, topY, cw, ch, pile[pile.length - 1]);
      } else {
        ctx.fillStyle = 'rgba(254, 243, 199, 0.32)';
        ctx.font = `900 ${Math.max(16, Math.floor(cw * 0.42))}px ${FONT_STACK}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(suitIcons[f], fx + cw / 2, topY + ch / 2);
      }
      hitZones.solitaire.foundations.push({ f, x: fx, y: topY, w: cw, h: ch });
    }

    // 7 Tableau columns
    const availH = H - tabY - 12;
    for (let c = 0; c < 7; c++) {
      const tx = ox + c * (cw + gap);
      const pile = st.tableau[c];
      drawRoundedRect(ctx, tx, tabY, cw, ch, 7);
      ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 1.2; ctx.stroke();
      if (!pile.length) {
        hitZones.solitaire.tableau.push({ col: c, cardIdx: -1, x: tx, y: tabY, w: cw, h: ch });
        continue;
      }
      const downStep = Math.max(8, Math.min(14, ch * 0.16));
      const upCount = pile.filter(x => x.faceUp).length;
      const downCount = pile.length - upCount;
      const maxUpStep = Math.max(15, Math.min(26, (availH - ch - downCount * downStep) / Math.max(1, upCount - 1)));
      let cy = tabY;
      for (let i = 0; i < pile.length; i++) {
        const card = pile[i];
        const isLast = i === pile.length - 1;
        const isHint = hint && hint.zone === 'tableau' && hint.col === c && hint.cardIdx === i;
        drawPlayingCard(ctx, tx, cy, cw, ch, card, { hint: isHint });
        const hitH = isLast ? ch : (card.faceUp ? maxUpStep : downStep);
        if (card.faceUp) {
          hitZones.solitaire.tableau.push({ col: c, cardIdx: i, x: tx, y: cy, w: cw, h: hitH });
        }
        cy += card.faceUp ? maxUpStep : downStep;
      }
    }

    // Celebratory cascading cards on win!
    if (st.won) {
      for (let i = 0; i < 8; i++) {
        const bx = ((now * 0.12 + i * 97) % (W + 60)) - 30;
        const by = H * 0.45 + Math.abs(Math.sin(now * 0.005 + i * 0.9)) * (-H * 0.34) + 60;
        drawPlayingCard(ctx, bx, by, cw * 0.85, ch * 0.85, { faceUp: true, suit: S.SOL_SUITS[i % 4], rank: 13 - (i % 4), red: i % 2 === 1 });
      }
    }
  }

  /* ==================== 3. 🔢 經典數獨 (SUDOKU) RENDERER ==================== */
  function drawSudokuBoard(ctx, st, now, env) {
    const W = env.width, H = env.height;
    const wood = getAsset('tex_wood_kaya');
    if (wood) drawCoverImage(ctx, wood, 0, 0, W, H, 1);
    else { ctx.fillStyle = '#c88d3b'; ctx.fillRect(0, 0, W, H); }

    const pad = 12;
    const side = Math.min(W - pad * 2, H - pad * 2);
    const ox = (W - side) / 2, oy = (H - side) / 2;
    const n = st.size, cell = side / n;
    hitZones.sudoku = { ox, oy, cell, size: n };

    // Marble/ivory board plate with drop shadow
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.36)';
    drawRoundedRect(ctx, ox - 3, oy - 1, side + 8, side + 8, 12); ctx.fill();
    drawRoundedRect(ctx, ox - 4, oy - 4, side + 8, side + 8, 11);
    ctx.fillStyle = '#fffdf7'; ctx.fill();
    const marble = getAsset('tex_marble');
    if (marble) {
      ctx.save();
      drawRoundedRect(ctx, ox, oy, side, side, 8); ctx.clip();
      drawCoverImage(ctx, marble, ox, oy, side, side, 0.32);
      ctx.restore();
    }

    const conflicts = S.sdGetConflicts(st);
    const sel = st.selected;
    const selVal = sel ? st.grid[sel.r][sel.c] : 0;
    const hint = (FCS.hintMove && FCS.hintMove.game === 'sudoku') ? FCS.hintMove : null;
    const pulse = 0.6 + 0.4 * Math.sin(now * 0.009);

    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const x = ox + c * cell, y = oy + r * cell;
        const val = st.grid[r][c];
        const isSel = sel && sel.c === c && sel.r === r;
        const isPeer = sel && (sel.c === c || sel.r === r || (Math.floor(sel.r / st.boxR) === Math.floor(r / st.boxR) && Math.floor(sel.c / st.boxC) === Math.floor(c / st.boxC)));
        const isSameVal = selVal > 0 && val === selVal && !isSel;
        const isBad = conflicts.has(`${c},${r}`);

        if (isBad) ctx.fillStyle = 'rgba(239, 68, 68, 0.26)';
        else if (isSel) ctx.fillStyle = 'rgba(250, 204, 21, 0.42)';
        else if (isSameVal) ctx.fillStyle = 'rgba(59, 130, 246, 0.24)';
        else if (isPeer) ctx.fillStyle = 'rgba(251, 191, 36, 0.14)';
        else if ((Math.floor(r / st.boxR) + Math.floor(c / st.boxC)) % 2 === 1) ctx.fillStyle = 'rgba(180, 120, 55, 0.06)';
        else ctx.fillStyle = 'rgba(255,255,255,0)';
        ctx.fillRect(x, y, cell, cell);

        if (val > 0) {
          ctx.fillStyle = isBad ? '#dc2626' : (st.given[r][c] ? '#1e293b' : '#2563eb');
          ctx.font = `${st.given[r][c] ? 900 : 800} ${Math.max(14, Math.floor(cell * 0.56))}px ${FONT_STACK}`;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(String(val), x + cell / 2, y + cell / 2 + 1);
        } else if (st.notes[r][c] && st.notes[r][c].length) {
          const colsSub = n <= 4 ? 2 : 3;
          ctx.fillStyle = '#64748b';
          ctx.font = `700 ${Math.max(8, Math.floor(cell * 0.24))}px ${FONT_STACK}`;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          st.notes[r][c].forEach(num => {
            const idx = num - 1;
            const sc = idx % colsSub, sr = Math.floor(idx / colsSub);
            ctx.fillText(String(num), x + (sc + 0.5) * (cell / colsSub), y + (sr + 0.5) * (cell / Math.ceil(n / colsSub)));
          });
        }

        if (hint && hint.c === c && hint.r === r) {
          ctx.strokeStyle = `rgba(34, 211, 238, ${pulse})`; ctx.lineWidth = 3.2;
          ctx.strokeRect(x + 2, y + 2, cell - 4, cell - 4);
        }
      }
    }

    // Fine cell lines & bold carved box lines
    for (let i = 0; i <= n; i++) {
      ctx.strokeStyle = (i % st.boxC === 0) ? '#451a03' : 'rgba(120, 53, 15, 0.25)';
      ctx.lineWidth = (i % st.boxC === 0) ? 2.6 : 1;
      ctx.beginPath(); ctx.moveTo(ox + i * cell, oy); ctx.lineTo(ox + i * cell, oy + side); ctx.stroke();

      ctx.strokeStyle = (i % st.boxR === 0) ? '#451a03' : 'rgba(120, 53, 15, 0.25)';
      ctx.lineWidth = (i % st.boxR === 0) ? 2.6 : 1;
      ctx.beginPath(); ctx.moveTo(ox, oy + i * cell); ctx.lineTo(ox + side, oy + i * cell); ctx.stroke();
    }
    if (sel) {
      ctx.strokeStyle = '#d97706'; ctx.lineWidth = 3;
      ctx.strokeRect(ox + sel.c * cell + 1.5, oy + sel.r * cell + 1.5, cell - 3, cell - 3);
    }
    ctx.restore();
  }

  /* ==================== 4. 🧊 2048 寶石方塊 RENDERER ==================== */
  const GEM_PALETTE = {
    2:    ['#fef3c7', '#fde68a', '#78350f'],
    4:    ['#fed7aa', '#fdba74', '#7c2d12'],
    8:    ['#fb923c', '#ea580c', '#ffffff'],
    16:   ['#f87171', '#dc2626', '#ffffff'],
    32:   ['#f472b6', '#db2777', '#ffffff'],
    64:   ['#e879f9', '#a21caf', '#ffffff'],
    128:  ['#fbbf24', '#d97706', '#ffffff'],
    256:  ['#34d399', '#059669', '#ffffff'],
    512:  ['#38bdf8', '#0284c7', '#ffffff'],
    1024: ['#818cf8', '#4338ca', '#fef08a'],
    2048: ['#facc15', '#a855f7', '#fffbeb']
  };

  function draw2048Board(ctx, st, now, env) {
    const W = env.width, H = env.height;
    const bgTex = getAsset('board_lostcities');
    if (bgTex) {
      drawCoverImage(ctx, bgTex, 0, 0, W, H, 1);
      ctx.fillStyle = 'rgba(20, 12, 6, 0.45)'; ctx.fillRect(0, 0, W, H);
    } else {
      ctx.fillStyle = '#26170d'; ctx.fillRect(0, 0, W, H);
    }

    const pad = 14;
    const side = Math.min(W - pad * 2, H - pad * 2);
    const ox = (W - side) / 2, oy = (H - side) / 2;
    const n = st.size;
    const gap = Math.max(7, side * 0.028);
    const cell = (side - gap * (n + 1)) / n;

    // Carved dark walnut tray
    drawRoundedRect(ctx, ox, oy, side, side, 16);
    ctx.fillStyle = 'rgba(28, 17, 10, 0.9)'; ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)'; ctx.lineWidth = 2.2; ctx.stroke();

    const animT = Math.min(1, (now - (st.lastAnimTs || 0)) / 140);
    const mergedSet = new Set((st.lastMerged || []).map(m => `${m.c},${m.r}`));

    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const x = ox + gap + c * (cell + gap);
        const y = oy + gap + r * (cell + gap);
        // Empty recessed slot
        drawRoundedRect(ctx, x, y, cell, cell, 11);
        ctx.fillStyle = 'rgba(255, 245, 225, 0.07)'; ctx.fill();
        ctx.strokeStyle = 'rgba(255, 245, 225, 0.08)'; ctx.lineWidth = 1; ctx.stroke();

        const val = st.grid[r][c];
        if (!val) continue;

        let sc = 1;
        if (animT < 1) {
          if (st.lastSpawn && st.lastSpawn.c === c && st.lastSpawn.r === r) sc = 0.45 + 0.55 * animT;
          else if (mergedSet.has(`${c},${r}`)) sc = 1 + Math.sin(animT * Math.PI) * 0.14;
        }

        const [hi, lo, fg] = GEM_PALETTE[val] || ['#fde047', '#9333ea', '#ffffff'];
        ctx.save();
        ctx.translate(x + cell / 2, y + cell / 2);
        ctx.scale(sc, sc);
        // Drop shadow
        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        drawRoundedRect(ctx, -cell / 2 + 2, -cell / 2 + 4, cell, cell, 11); ctx.fill();
        // 3D gemstone body
        const g = ctx.createLinearGradient(-cell / 2, -cell / 2, cell / 2, cell / 2);
        g.addColorStop(0, hi); g.addColorStop(1, lo);
        ctx.fillStyle = g;
        drawRoundedRect(ctx, -cell / 2, -cell / 2, cell, cell, 11); ctx.fill();
        ctx.strokeStyle = val >= 128 ? '#fef08a' : 'rgba(255,255,255,0.45)';
        ctx.lineWidth = val >= 2048 ? 2.6 : 1.5; ctx.stroke();
        // Top glossy crystal facet
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        drawRoundedRect(ctx, -cell / 2 + 4, -cell / 2 + 4, cell - 8, cell * 0.34, 7); ctx.fill();

        const digits = String(val).length;
        const fSize = Math.floor(cell * (digits >= 4 ? 0.31 : (digits === 3 ? 0.38 : 0.46)));
        ctx.fillStyle = fg;
        ctx.font = `900 ${Math.max(13, fSize)}px ${FONT_STACK}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(val), 0, 1);
        ctx.restore();
      }
    }
  }

  /* ==================== 5. 🧩 滑塊拼圖／三國華容道 RENDERER ==================== */
  function drawKlotskiBoard(ctx, st, now, env) {
    const W = env.width, H = env.height;
    const wood = getAsset('tex_wood_kaya');
    if (wood) drawCoverImage(ctx, wood, 0, 0, W, H, 1);
    else { ctx.fillStyle = '#c88d3b'; ctx.fillRect(0, 0, W, H); }

    const cols = st.cols, rows = st.rows;
    const padX = 16, padY = st.mode === 'klotski' ? 24 : 16;
    const cell = Math.min((W - padX * 2) / cols, (H - padY * 2 - (st.mode === 'klotski' ? 16 : 0)) / rows);
    const bw = cell * cols, bh = cell * rows;
    const ox = (W - bw) / 2, oy = (H - bh - (st.mode === 'klotski' ? 12 : 0)) / 2;

    // Carved dark mahogany box frame
    drawRoundedRect(ctx, ox - 8, oy - 8, bw + 16, bh + 16, 14);
    ctx.fillStyle = '#3b1d0a'; ctx.fill();
    ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2.4; ctx.stroke();
    drawRoundedRect(ctx, ox - 2, oy - 2, bw + 4, bh + 4, 9);
    ctx.fillStyle = '#1e0f05'; ctx.fill();

    const hint = (FCS.hintMove && FCS.hintMove.game === 'klotski') ? FCS.hintMove : null;
    const pulse = 0.6 + 0.4 * Math.sin(now * 0.009);

    if (st.mode === 'slide') {
      hitZones.klotski = { mode: 'slide', ox, oy, cell, cols, rows };
      for (let i = 0; i < st.board.length; i++) {
        const val = st.board[i];
        if (val === 0) continue;
        const r = Math.floor(i / cols), c = i % cols;
        const x = ox + c * cell + 3, y = oy + r * cell + 3, s = cell - 6;
        const isCorrect = val === i + 1;
        const isHint = hint && hint.idx === i;
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        drawRoundedRect(ctx, x + 2, y + 3, s, s, 10); ctx.fill();
        const g = ctx.createLinearGradient(x, y, x + s, y + s);
        if (isCorrect) { g.addColorStop(0, '#fde68a'); g.addColorStop(1, '#d97706'); }
        else { g.addColorStop(0, '#f5d08a'); g.addColorStop(1, '#a16207'); }
        ctx.fillStyle = g;
        drawRoundedRect(ctx, x, y, s, s, 10); ctx.fill();
        ctx.strokeStyle = isHint ? `rgba(34,211,238,${pulse})` : (isCorrect ? '#fef08a' : '#78350f');
        ctx.lineWidth = isHint ? 3.2 : 1.8; ctx.stroke();
        ctx.fillStyle = '#3b1d0a';
        ctx.font = `900 ${Math.max(18, Math.floor(s * 0.45))}px ${FONT_STACK}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(val), x + s / 2, y + s / 2 + 1);
        ctx.restore();
      }
      return;
    }

    // Klotski bottom exit gate
    const exitX = ox + cell, exitW = cell * 2, exitY = oy + bh + 1;
    ctx.fillStyle = '#fde047';
    drawRoundedRect(ctx, exitX, exitY, exitW, 16, 6); ctx.fill();
    ctx.fillStyle = '#78350f'; ctx.font = `900 10.5px ${FONT_STACK}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('▼ 華容道出口 ▼', exitX + exitW / 2, exitY + 8.5);

    hitZones.klotski = { mode: 'klotski', ox, oy, cell, pieces: [] };
    const kindColors = {
      hero: ['#ef4444', '#991b1b', '#fef08a'],
      horz: ['#16a34a', '#14532d', '#fef3c7'],
      vert: ['#2563eb', '#1e3a8a', '#ffffff'],
      pawn: ['#d97706', '#78350f', '#fffbeb']
    };

    for (const p of st.pieces) {
      const x = ox + p.x * cell + 3, y = oy + p.y * cell + 3;
      const pw = p.w * cell - 6, ph = p.h * cell - 6;
      const [hi, lo, fg] = kindColors[p.kind] || kindColors.pawn;
      const isHint = hint && hint.pieceId === p.id;
      const isSel = st.selectedId === p.id;

      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.48)';
      drawRoundedRect(ctx, x + 2, y + 3.5, pw, ph, 10); ctx.fill();
      const g = ctx.createLinearGradient(x, y, x + pw, y + ph);
      g.addColorStop(0, hi); g.addColorStop(1, lo);
      ctx.fillStyle = g;
      drawRoundedRect(ctx, x, y, pw, ph, 10); ctx.fill();
      ctx.strokeStyle = isHint ? `rgba(34,211,238,${pulse})` : (isSel ? '#fde047' : 'rgba(254, 243, 199, 0.55)');
      ctx.lineWidth = (isHint || isSel) ? 3 : 1.8; ctx.stroke();

      // Inner wood bevel highlight
      ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1;
      drawRoundedRect(ctx, x + 3, y + 3, pw - 6, ph - 6, 7); ctx.stroke();

      ctx.fillStyle = fg;
      const fSize = p.kind === 'hero' ? Math.floor(cell * 0.46) : Math.floor(cell * 0.34);
      ctx.font = `900 ${Math.max(13, fSize)}px ${FONT_STACK}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if (p.kind === 'vert' && p.label.length === 2) {
        ctx.fillText(p.label[0], x + pw / 2, y + ph * 0.36);
        ctx.fillText(p.label[1], x + pw / 2, y + ph * 0.66);
      } else {
        ctx.fillText(p.label, x + pw / 2, y + ph / 2 + 1);
      }
      ctx.restore();

      hitZones.klotski.pieces.push({ id: p.id, x, y, w: pw, h: ph });
    }
  }

  FCS.renderSolo = {
    drawSoloMineBoard,
    drawSolitaireBoard,
    drawSudokuBoard,
    draw2048Board,
    drawKlotskiBoard,
    getHitZones: () => hitZones
  };
})(window.FCS = window.FCS || {});
