/* ============================================================================
 * 親子棋館 v4.1.0 — Solo Games Controller, Records, Daily Challenge & QR Seed Race
 * ============================================================================ */
(function (FCS) {
  'use strict';

  const RECORDS_KEY = 'family_chess_suite_solo_records_v41';
  const DAILY_KEY   = 'family_chess_suite_daily_v41';
  const S = FCS.solo;

  let records = (function () {
    try { return JSON.parse(localStorage.getItem(RECORDS_KEY) || '{}'); } catch (_) { return {}; }
  })();
  let dailyLog = (function () {
    try { return JSON.parse(localStorage.getItem(DAILY_KEY) || '{}'); } catch (_) { return {}; }
  })();

  function saveRecords() { try { localStorage.setItem(RECORDS_KEY, JSON.stringify(records)); } catch (_) {} }
  function saveDailyLog() { try { localStorage.setItem(DAILY_KEY, JSON.stringify(dailyLog)); } catch (_) {} }

  function getBestRecord(gk, variant) {
    return (records[gk] && records[gk][variant]) || null;
  }

  function recordSoloWin(gk, st) {
    if (!records[gk]) records[gk] = {};
    const cur = records[gk][st.variant] || { bestSec: null, bestScore: 0, bestMoves: null, wins: 0 };
    cur.wins = (cur.wins || 0) + 1;
    if (st.elapsedSec > 0 && (cur.bestSec === null || st.elapsedSec < cur.bestSec)) cur.bestSec = st.elapsedSec;
    if (typeof st.score === 'number' && st.score > (cur.bestScore || 0)) cur.bestScore = st.score;
    if (typeof st.moves === 'number' && st.moves > 0 && (cur.bestMoves === null || st.moves < cur.bestMoves)) cur.bestMoves = st.moves;
    records[gk][st.variant] = cur;
    saveRecords();

    // Check if today's Daily Challenge was just completed!
    const daily = S.getDailyChallengeInfo();
    if (st.isDaily && st.dailyDateKey === daily.dateKey && !dailyLog[daily.dateKey]) {
      dailyLog[daily.dateKey] = { game: gk, variant: st.variant, sec: st.elapsedSec, moves: st.moves || 0, ts: Date.now() };
      saveDailyLog();
      if (FCS.unlockBadge) FCS.unlockBadge('daily_champ');
      if (FCS.showToast) FCS.showToast(`📅 每日挑戰打卡成功！用時 ${FCS.formatDuration(st.elapsedSec)}！`);
    }
    if (FCS.unlockBadge) {
      if (gk === 'solomine') FCS.unlockBadge('solo_mine_ace');
      if (gk === 'solitaire') FCS.unlockBadge('solo_solitaire_ace');
      if (gk === 'sudoku') FCS.unlockBadge('solo_sudoku_ace');
      if (gk === 'game2048') FCS.unlockBadge('solo_2048_ace');
      if (gk === 'klotski') FCS.unlockBadge('solo_klotski_ace');
      if (gk === 'nonogram') FCS.unlockBadge('nono_artist');
      if (gk === 'pegsolitaire') FCS.unlockBadge('peg_grandmaster');
    }
    if (FCS.quest) FCS.quest.notifyEvent('solo_win', { game: gk });
    if (FCS.audio) FCS.audio.playSfx('win');
    if (FCS.fx && FCS.fx.spawnConfetti) FCS.fx.spawnConfetti(60);
  }

  function getDailyLog() { return dailyLog; }

  function createSoloState(gk, variant, seed, isDaily = false) {
    let st;
    if (gk === 'solomine') st = S.createSoloMineState(variant || 'easy', seed);
    else if (gk === 'solitaire') st = S.createSolitaireState(variant || 'draw1', seed);
    else if (gk === 'sudoku') st = S.createSudokuState(variant || '9x9_easy', seed);
    else if (gk === 'game2048') st = S.create2048State(variant || '4x4', seed);
    else if (gk === 'klotski') st = S.createKlotskiState(variant || 'klotski_1', seed);
    else if (gk === 'nonogram') st = FCS.v5.createNonogramState(variant || '5x5_0', seed);
    else if (gk === 'pegsolitaire') st = FCS.v5.createPegSolitaireState(variant || 'english', seed);
    else return null;
    st.isDaily = Boolean(isDaily);
    if (isDaily) st.dailyDateKey = S.getDailyChallengeInfo().dateKey;
    return st;
  }

  let autoCompleteTimer = null;
  function stopAutoComplete() {
    if (autoCompleteTimer) { clearInterval(autoCompleteTimer); autoCompleteTimer = null; }
  }

  function startSolitaireAutoComplete(st, onUpdate) {
    stopAutoComplete();
    st.autoCompleting = true;
    autoCompleteTimer = setInterval(() => {
      if (FCS.currentGame !== 'solitaire' || !st.autoCompleting || st.won) {
        stopAutoComplete();
        return;
      }
      const moved = S.solStepAutoComplete(st);
      if (moved && FCS.audio) FCS.audio.playSfx('move');
      if (st.won) {
        stopAutoComplete();
        recordSoloWin('solitaire', st);
      }
      if (!moved) stopAutoComplete();
      if (onUpdate) onUpdate();
    }, 95);
  }

  /* ==================== POINTER & GESTURE HANDLING ==================== */
  let ptrDown = null;
  let longPressTimer = null;
  let longPressFired = false;

  function clearLongPress() {
    if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
  }

  function handlePointerDown(gk, st, x, y, onUpdate) {
    clearLongPress();
    longPressFired = false;
    ptrDown = { x, y, startPanX: st.panX || 0, startPanY: st.panY || 0, dragged: false, pieceId: null };

    if (gk === 'nonogram') {
      const hz = FCS.renderV5 && FCS.renderV5.getHitZones().nonogram;
      if (hz && !st.won) {
        const c = Math.floor((x - hz.ox) / hz.cell);
        const r = Math.floor((y - hz.oy) / hz.cell);
        if (c >= 0 && c < hz.size && r >= 0 && r < hz.size) {
          const curVal = st.grid[r][c];
          const paintTarget = st.tool === 'fill' ? (curVal === 1 ? 0 : 1) : (curVal === 2 ? 0 : 2);
          ptrDown.nonoPaintVal = paintTarget;
          ptrDown.nonoLastKey = `${r},${c}`;
          const res = FCS.v5.nonoApplyCell(st, c, r, st.tool);
          if (res.changed) {
            if (FCS.audio) FCS.audio.playSfx(res.wrong ? 'check' : 'stone');
            if (res.won) {
              recordSoloWin('nonogram', st);
              if (FCS.audio) FCS.audio.speakCantonese(`好叻呀！畫出${st.puzzleName.replace(/^[^\u4e00-\u9fff]+/, '')}啦！`, true);
            }
            if (onUpdate) onUpdate();
          }
        }
      }
      return;
    }

    if (gk === 'solomine') {
      const hz = FCS.renderSolo.getHitZones().solomine;
      if (hz) {
        const c = Math.floor((x - hz.gx) / hz.cell);
        const r = Math.floor((y - hz.gy) / hz.cell);
        if (c >= 0 && c < hz.cols && r >= 0 && r < hz.rows) {
          longPressTimer = setTimeout(() => {
            if (ptrDown && !ptrDown.dragged) {
              longPressFired = true;
              const res = S.smToggleFlag(st, c, r);
              if (res.changed && FCS.audio) FCS.audio.playSfx('select');
              if (onUpdate) onUpdate();
            }
          }, 380);
        }
      }
    } else if (gk === 'klotski' && st.mode === 'klotski') {
      const hz = FCS.renderSolo.getHitZones().klotski;
      if (hz && hz.pieces) {
        const hit = hz.pieces.find(p => x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h);
        if (hit) ptrDown.pieceId = hit.id;
      }
    }
  }

  function handlePointerMove(gk, st, x, y) {
    if (!ptrDown) return;
    const dx = x - ptrDown.x, dy = y - ptrDown.y;
    if (Math.hypot(dx, dy) > 10) {
      ptrDown.dragged = true;
      clearLongPress();
    }
    if (gk === 'nonogram' && ptrDown && !st.won) {
      const hz = FCS.renderV5 && FCS.renderV5.getHitZones().nonogram;
      if (hz) {
        const c = Math.floor((x - hz.ox) / hz.cell);
        const r = Math.floor((y - hz.oy) / hz.cell);
        const key = `${r},${c}`;
        if (c >= 0 && c < hz.size && r >= 0 && r < hz.size && ptrDown.nonoLastKey !== key) {
          ptrDown.nonoLastKey = key;
          const targetVal = ptrDown.nonoPaintVal;
          if (st.grid[r][c] !== targetVal) {
            const res = FCS.v5.nonoApplyCell(st, c, r, targetVal === 0 ? (st.grid[r][c] === 1 ? 'fill' : 'cross') : (targetVal === 1 ? 'fill' : 'cross'));
            if (res.changed) {
              if (FCS.audio) FCS.audio.playSfx(res.wrong ? 'check' : 'stone');
              if (res.won) {
                recordSoloWin('nonogram', st);
                if (FCS.audio) FCS.audio.speakCantonese(`好叻呀！解開數織啦！`, true);
              }
            }
          }
        }
      }
      return;
    }

    if (gk === 'solomine' && ptrDown.dragged) {
      const hz = FCS.renderSolo.getHitZones().solomine;
      if (hz && hz.canPan) {
        st.panX = ptrDown.startPanX + dx;
        st.panY = ptrDown.startPanY + dy;
      }
    }
  }

  function handlePointerUp(gk, st, x, y, onUpdate) {
    clearLongPress();
    if (!ptrDown) return;
    const dx = x - ptrDown.x, dy = y - ptrDown.y;
    const dist = Math.hypot(dx, dy);
    const wasDragged = ptrDown.dragged;
    const downPieceId = ptrDown.pieceId;
    ptrDown = null;

    if (longPressFired) return;
    FCS.hintMove = null;

    if (gk === 'nonogram') {
      if (onUpdate) onUpdate();
      return;
    }

    if (gk === 'pegsolitaire') {
      const hz = FCS.renderV5 && FCS.renderV5.getHitZones().peg;
      if (!hz || st.gameOver) return;
      const c = Math.round((x - hz.cx) / hz.step + 3);
      const r = Math.round((y - hz.cy) / hz.step + 3);
      if (!FCS.v5.pegIsValidHole(r, c)) return;
      const mv = (st.validMoves || []).find(m => m.toR === r && m.toC === c);
      if (mv) {
        const res = FCS.v5.pegApplyMove(st, mv);
        if (FCS.audio) FCS.audio.playSfx('capture');
        const tx = hz.cx + (mv.toC - 3) * hz.step, ty = hz.cy + (mv.toR - 3) * hz.step;
        if (FCS.fx && FCS.fx.spawnDust) FCS.fx.spawnDust(tx, ty, hz.step, '#6ee7b7', 10);
        if (res.ended) {
          if (res.won) recordSoloWin('pegsolitaire', st);
          else if (FCS.quest) FCS.quest.notifyEvent('game_complete', { game: 'pegsolitaire' });
          if (FCS.showToast) FCS.showToast(`💎 ${res.title}`);
        }
        if (onUpdate) onUpdate();
        return;
      }
      if (st.board[r][c] === 1) {
        if (st.selected && st.selected.r === r && st.selected.c === c) {
          st.selected = null; st.validMoves = [];
        } else {
          st.selected = { r, c };
          st.validMoves = FCS.v5.pegGetMovesFor(st.board, r, c);
          if (FCS.audio) FCS.audio.playSfx('select');
        }
        if (onUpdate) onUpdate();
      } else {
        st.selected = null; st.validMoves = [];
        if (onUpdate) onUpdate();
      }
      return;
    }

    if (gk === 'solomine') {
      if (wasDragged) return;
      const hz = FCS.renderSolo.getHitZones().solomine;
      if (!hz) return;
      const c = Math.floor((x - hz.gx) / hz.cell);
      const r = Math.floor((y - hz.gy) / hz.cell);
      if (c < 0 || c >= hz.cols || r < 0 || r >= hz.rows) return;
      const res = (st.flagMode && !st.revealed[r][c]) ? S.smToggleFlag(st, c, r) : S.smRevealCell(st, c, r);
      if (res.changed) {
        if (res.boom) {
          if (FCS.audio) FCS.audio.playSfx('capture');
          if (FCS.fx && FCS.fx.spawnExplosion) FCS.fx.spawnExplosion(x, y, hz.cell);
        } else if (res.won) {
          recordSoloWin('solomine', st);
        } else {
          if (FCS.audio) FCS.audio.playSfx(res.flagged !== undefined ? 'select' : 'move');
        }
        if (onUpdate) onUpdate();
      }
      return;
    }

    if (gk === 'solitaire') {
      const hz = FCS.renderSolo.getHitZones().solitaire;
      if (!hz) return;
      const inBox = (b) => b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
      if (inBox(hz.stock)) {
        if (S.solTapStock(st) && FCS.audio) FCS.audio.playSfx('move');
        if (onUpdate) onUpdate();
        return;
      }
      if (inBox(hz.waste)) {
        if (S.solAutoMove(st, 'waste', 0, 0)) {
          if (FCS.audio) FCS.audio.playSfx('move');
          if (st.won) recordSoloWin('solitaire', st);
        } else if (FCS.audio) FCS.audio.playSfx('select');
        if (onUpdate) onUpdate();
        return;
      }
      // Check tableau from top-most drawn card backwards
      for (let i = hz.tableau.length - 1; i >= 0; i--) {
        const t = hz.tableau[i];
        if (inBox(t) && t.cardIdx >= 0) {
          if (S.solAutoMove(st, 'tableau', t.col, t.cardIdx)) {
            if (FCS.audio) FCS.audio.playSfx('move');
            if (st.won) recordSoloWin('solitaire', st);
          } else if (FCS.audio) FCS.audio.playSfx('select');
          if (onUpdate) onUpdate();
          return;
        }
      }
      return;
    }

    if (gk === 'sudoku') {
      const hz = FCS.renderSolo.getHitZones().sudoku;
      if (!hz) return;
      const c = Math.floor((x - hz.ox) / hz.cell);
      const r = Math.floor((y - hz.oy) / hz.cell);
      if (c >= 0 && c < hz.size && r >= 0 && r < hz.size) {
        st.selected = { c, r };
        if (FCS.audio) FCS.audio.playSfx('select');
        if (onUpdate) onUpdate();
      }
      return;
    }

    if (gk === 'game2048') {
      if (dist >= 22) {
        const dir = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
        const res = S.g2048Move(st, dir);
        if (res.changed) {
          if (FCS.audio) FCS.audio.playSfx(res.gain > 0 ? 'capture' : 'move');
          if (res.justReached2048) recordSoloWin('game2048', st);
          else if (st.score > 0) {
            // Update high score live
            if (!records.game2048) records.game2048 = {};
            const cur = records.game2048[st.variant] || { bestScore: 0, wins: 0 };
            if (st.score > (cur.bestScore || 0)) { cur.bestScore = st.score; records.game2048[st.variant] = cur; saveRecords(); }
          }
          if (onUpdate) onUpdate();
        }
      }
      return;
    }

    if (gk === 'klotski') {
      const hz = FCS.renderSolo.getHitZones().klotski;
      if (!hz) return;
      if (st.mode === 'slide') {
        const c = Math.floor((x - hz.ox) / hz.cell);
        const r = Math.floor((y - hz.oy) / hz.cell);
        if (c >= 0 && c < hz.cols && r >= 0 && r < hz.rows) {
          if (S.klMoveSlideTile(st, r * hz.cols + c)) {
            if (FCS.audio) FCS.audio.playSfx('move');
            if (st.won) recordSoloWin('klotski', st);
            if (onUpdate) onUpdate();
          }
        }
        return;
      }
      // Klotski drag or tap
      const pid = downPieceId || (hz.pieces.find(p => x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h) || {}).id;
      if (!pid) return;
      let dir = null;
      if (dist >= 18) {
        dir = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      }
      if (S.klMoveKlotskiPiece(st, pid, dir)) {
        if (FCS.audio) FCS.audio.playSfx('move');
        if (st.won) recordSoloWin('klotski', st);
        if (onUpdate) onUpdate();
      } else {
        st.selectedId = pid;
        if (onUpdate) onUpdate();
      }
    }
  }

  function handleKeyDown(gk, st, e, onUpdate) {
    if (gk === 'game2048') {
      const map = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
      const dir = map[e.code];
      if (dir) {
        e.preventDefault();
        const res = S.g2048Move(st, dir);
        if (res.changed) {
          if (FCS.audio) FCS.audio.playSfx(res.gain > 0 ? 'capture' : 'move');
          if (res.justReached2048) recordSoloWin('game2048', st);
          if (onUpdate) onUpdate();
        }
      }
    } else if (gk === 'sudoku') {
      if (e.key >= '1' && e.key <= String(st.size)) {
        const res = S.sdInputNum(st, Number(e.key));
        if (res.changed) {
          if (FCS.audio) FCS.audio.playSfx(res.conflict ? 'capture' : 'move');
          if (res.won) recordSoloWin('sudoku', st);
          if (onUpdate) onUpdate();
        }
      } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
        if (S.sdInputNum(st, 0).changed && onUpdate) onUpdate();
      }
    } else if (gk === 'klotski' && st.mode === 'klotski' && st.selectedId) {
      const map = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
      if (map[e.code]) {
        e.preventDefault();
        if (S.klMoveKlotskiPiece(st, st.selectedId, map[e.code])) {
          if (FCS.audio) FCS.audio.playSfx('move');
          if (st.won) recordSoloWin('klotski', st);
          if (onUpdate) onUpdate();
        }
      }
    }
  }

  function undoSolo(gk, st) {
    let ok = false;
    if (gk === 'solomine') ok = S.smUndo(st);
    else if (gk === 'solitaire') ok = S.solUndo(st);
    else if (gk === 'sudoku') ok = S.sdUndo(st);
    else if (gk === 'game2048') ok = S.g2048Undo(st);
    else if (gk === 'klotski') ok = S.klUndo(st);
    else if (gk === 'nonogram') ok = FCS.v5.nonoUndo(st);
    else if (gk === 'pegsolitaire') ok = FCS.v5.pegUndo(st);
    return ok;
  }

  function hintSolo(gk, st) {
    if (gk === 'solomine') return S.smHint(st);
    if (gk === 'solitaire') return S.solHint(st);
    if (gk === 'sudoku') return S.sdHint(st);
    if (gk === 'game2048') return S.g2048Hint(st);
    if (gk === 'klotski') return S.klHint(st);
    if (gk === 'nonogram') return FCS.v5.nonoHint(st);
    if (gk === 'pegsolitaire') return FCS.v5.pegHint(st);
    return null;
  }

  /* ==================== SUB-TOOLBAR UI ==================== */
  function renderSubBar(container, gk, st, onVariantChange, onUpdate) {
    container.innerHTML = '';
    const mkBtn = (text, active, onClick, extraCls = '') => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `solo-sub-btn ${active ? 'active' : ''} ${extraCls}`.trim();
      b.textContent = text;
      b.addEventListener('click', onClick);
      return b;
    };

    if (gk === 'solomine') {
      const row = document.createElement('div'); row.className = 'solo-sub-row';
      row.appendChild(mkBtn(st.flagMode ? '🚩 插旗模式' : '⛏️ 掘開模式', st.flagMode, () => {
        st.flagMode = !st.flagMode;
        if (FCS.audio) FCS.audio.playSfx('select');
        onUpdate();
      }, 'accent'));
      Object.values(S.SM_VARIANTS).forEach(v => {
        row.appendChild(mkBtn(v.key === 'kids' ? '7×7' : (v.key === 'easy' ? '9×9' : (v.key === 'medium' ? '16×16' : '16×30')), st.variant === v.key, () => onVariantChange(v.key)));
      });
      container.appendChild(row);
    } else if (gk === 'solitaire') {
      const row = document.createElement('div'); row.className = 'solo-sub-row';
      Object.values(S.SOL_VARIANTS).forEach(v => {
        row.appendChild(mkBtn(v.label, st.variant === v.key, () => onVariantChange(v.key)));
      });
      if (S.solCanAutoComplete(st) && !st.autoCompleting) {
        row.appendChild(mkBtn('✨ 一鍵自動收牌', true, () => startSolitaireAutoComplete(st, onUpdate), 'accent'));
      }
      container.appendChild(row);
    } else if (gk === 'sudoku') {
      const row1 = document.createElement('div'); row1.className = 'solo-sub-row';
      row1.appendChild(mkBtn(st.noteMode ? '✏️ 筆記：開' : '✏️ 筆記：關', st.noteMode, () => {
        st.noteMode = !st.noteMode;
        if (FCS.audio) FCS.audio.playSfx('select');
        onUpdate();
      }, 'accent'));
      row1.appendChild(mkBtn('🧹 清除', false, () => {
        if (S.sdInputNum(st, 0).changed) onUpdate();
      }));
      const sel = document.createElement('select'); sel.className = 'solo-sub-select';
      Object.values(S.SD_VARIANTS).forEach(v => {
        const opt = document.createElement('option'); opt.value = v.key; opt.textContent = v.label;
        if (st.variant === v.key) opt.selected = true;
        sel.appendChild(opt);
      });
      sel.addEventListener('change', () => onVariantChange(sel.value));
      row1.appendChild(sel);
      container.appendChild(row1);

      const pad = document.createElement('div'); pad.className = 'solo-numpad';
      for (let num = 1; num <= st.size; num++) {
        pad.appendChild(mkBtn(String(num), false, () => {
          const res = S.sdInputNum(st, num);
          if (res.changed) {
            if (FCS.audio) FCS.audio.playSfx(res.conflict ? 'capture' : 'move');
            if (res.won) recordSoloWin('sudoku', st);
            onUpdate();
          }
        }, 'num-btn'));
      }
      container.appendChild(pad);
    } else if (gk === 'game2048') {
      const row = document.createElement('div'); row.className = 'solo-sub-row';
      Object.values(S.G2048_VARIANTS).forEach(v => {
        row.appendChild(mkBtn(v.label, st.variant === v.key, () => onVariantChange(v.key)));
      });
      [['⬅️', 'left'], ['⬆️', 'up'], ['⬇️', 'down'], ['➡️', 'right']].forEach(([ico, dir]) => {
        row.appendChild(mkBtn(ico, false, () => {
          const res = S.g2048Move(st, dir);
          if (res.changed) {
            if (FCS.audio) FCS.audio.playSfx(res.gain > 0 ? 'capture' : 'move');
            if (res.justReached2048) recordSoloWin('game2048', st);
            onUpdate();
          }
        }, 'dir-btn'));
      });
      container.appendChild(row);
    } else if (gk === 'klotski') {
      const row = document.createElement('div'); row.className = 'solo-sub-row';
      row.appendChild(mkBtn('3×3 拼圖', st.variant === 'slide3', () => onVariantChange('slide3')));
      row.appendChild(mkBtn('4×4 拼圖', st.variant === 'slide4', () => onVariantChange('slide4')));
      const sel = document.createElement('select'); sel.className = 'solo-sub-select';
      S.KLOTSKI_STAGES.forEach(s => {
        const opt = document.createElement('option'); opt.value = `klotski_${s.id}`; opt.textContent = s.name;
        if (st.variant === `klotski_${s.id}`) opt.selected = true;
        sel.appendChild(opt);
      });
      sel.addEventListener('change', () => onVariantChange(sel.value));
      row.appendChild(sel);
      container.appendChild(row);
    } else if (gk === 'nonogram') {
      const row = document.createElement('div'); row.className = 'solo-sub-row';
      row.appendChild(mkBtn(st.tool === 'fill' ? '⬛ 填色模式' : '❌ 標叉模式', st.tool === 'cross', () => {
        st.tool = st.tool === 'fill' ? 'cross' : 'fill';
        if (FCS.audio) FCS.audio.playSfx('select');
        onUpdate();
      }, 'accent'));
      row.appendChild(mkBtn('親子 5×5', st.size === 5, () => onVariantChange('5x5_0')));
      row.appendChild(mkBtn('經典 10×10', st.size === 10, () => onVariantChange('10x10_0')));
      const pool = st.size === 10 ? FCS.v5.NONO_PUZZLES_10 : FCS.v5.NONO_PUZZLES_5;
      const sel = document.createElement('select'); sel.className = 'solo-sub-select';
      pool.forEach((p, idx) => {
        const opt = document.createElement('option');
        opt.value = `${st.size}x${st.size}_${idx}`;
        opt.textContent = `第 ${idx + 1} 題 (${st.won && st.puzzleIdx === idx ? p.name : '神秘圖案'})`;
        if (st.puzzleIdx === idx) opt.selected = true;
        sel.appendChild(opt);
      });
      sel.addEventListener('change', () => onVariantChange(sel.value));
      row.appendChild(sel);
      container.appendChild(row);
    } else if (gk === 'pegsolitaire') {
      const row = document.createElement('div'); row.className = 'solo-sub-row';
      row.appendChild(mkBtn('💎 經典正中空位', st.variant === 'english', () => onVariantChange('english')));
      row.appendChild(mkBtn('🎲 隨機空位挑戰', st.variant === 'random', () => onVariantChange('random')));
      container.appendChild(row);
    }
  }

  /* ==================== SAME-SEED QR CODE RACE MODAL ==================== */
  function buildSeedUrl(gk, variant, seed) {
    const base = (location.protocol === 'http:' || location.protocol === 'https:')
      ? `${location.origin}${location.pathname}`
      : 'https://s03017664.github.io/FamilyChess/';
    return `${base}#seed=${encodeURIComponent(gk)}:${encodeURIComponent(variant)}:${encodeURIComponent(seed)}`;
  }

  function parseSeedFromUrl() {
    const raw = (location.hash || '').replace(/^#/, '') || (location.search || '').replace(/^\?/, '');
    const m = raw.match(/seed=([a-z0-9_]+):([a-z0-9_]+):([0-9]+)/i);
    if (!m) return null;
    return { game: m[1], variant: m[2], seed: Number(m[3]) };
  }

  function openSeedRaceModal(gk, st) {
    const modal = document.getElementById('seedRaceModal');
    if (!modal) return;
    const meta = FCS.GAME_META[gk] || { label: gk };
    const url = buildSeedUrl(gk, st.variant, st.seed);
    document.getElementById('seedRaceTitle').textContent = `📡 同題 QR 競速 — ${meta.short}`;
    document.getElementById('seedRaceCode').textContent = `種子碼 #${st.seed} · 難度 ${st.variant}`;
    document.getElementById('seedRaceMyStat').textContent = st.won
      ? `✅ 我方已完成：${FCS.formatDuration(st.elapsedSec)} · ${st.moves || 0} 步${st.score ? ` · ${st.score} 分` : ''}`
      : `⏱️ 進行中：${FCS.formatDuration(st.elapsedSec)} · ${st.moves || 0} 步`;

    const qrBox = document.getElementById('seedRaceQrBox');
    qrBox.innerHTML = '';
    if (window.QRCode) {
      new window.QRCode(qrBox, { text: url, width: 176, height: 176, colorDark: '#1e1b4b', colorLight: '#ffffff' });
    } else {
      qrBox.textContent = url;
    }

    const copyBtn = document.getElementById('btnCopySeedUrl');
    copyBtn.onclick = () => {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(() => FCS.showToast('✅ 已複製同題挑戰連結！')).catch(() => FCS.showToast(url));
      } else FCS.showToast(url);
    };

    const joinBtn = document.getElementById('btnApplyCustomSeed');
    joinBtn.onclick = () => {
      const inp = document.getElementById('inpCustomSeed');
      const val = Number(String(inp.value || '').replace(/[^0-9]/g, ''));
      if (!val) { FCS.showToast('請輸入數字種子碼！'); return; }
      modal.classList.add('hidden');
      if (FCS.launchSoloSeed) FCS.launchSoloSeed(gk, st.variant, val, false);
    };

    modal.classList.remove('hidden');
  }

  /* ==================== DAILY CHALLENGE CALENDAR MODAL ==================== */
  function openDailyCalendarModal(onLaunchDaily) {
    const modal = document.getElementById('dailyModal');
    if (!modal) return;
    const info = S.getDailyChallengeInfo();
    const doneToday = Boolean(dailyLog[info.dateKey]);
    document.getElementById('dailyTodayTitle').textContent = `📅 ${info.dateKey} · ${info.title}`;
    document.getElementById('dailyTodayStatus').textContent = doneToday
      ? `🏆 今日已打卡完成！（用時 ${FCS.formatDuration(dailyLog[info.dateKey].sec)}）`
      : '🎯 今日未完成 — 全球離線固定種子，完成即解鎖獎盃打卡！';

    const btnPlay = document.getElementById('btnLaunchDailyNow');
    btnPlay.onclick = () => {
      modal.classList.add('hidden');
      if (onLaunchDaily) onLaunchDaily(info);
    };

    // Build current month check-in grid
    const grid = document.getElementById('dailyCalGrid');
    grid.innerHTML = '';
    const now = new Date();
    const year = now.getFullYear(), month = now.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const p = n => String(n).padStart(2, '0');
    let monthCount = 0;
    for (let d = 1; d <= daysInMonth; d++) {
      const dk = `${year}-${p(month + 1)}-${p(d)}`;
      const isDone = Boolean(dailyLog[dk]);
      if (isDone) monthCount++;
      const cell = document.createElement('div');
      cell.className = `daily-cal-day ${isDone ? 'done' : ''} ${dk === info.dateKey ? 'today' : ''}`;
      cell.textContent = isDone ? '🏆' : String(d);
      grid.appendChild(cell);
    }
    document.getElementById('dailyMonthCount').textContent = `本月已打卡 ${monthCount} / ${daysInMonth} 日`;
    modal.classList.remove('hidden');
  }

  FCS.soloCtrl = {
    createSoloState,
    getBestRecord,
    recordSoloWin,
    getDailyLog,
    stopAutoComplete,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handleKeyDown,
    undoSolo,
    hintSolo,
    renderSubBar,
    openSeedRaceModal,
    openDailyCalendarModal,
    parseSeedFromUrl
  };
})(window.FCS = window.FCS || {});
