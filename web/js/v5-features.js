/* ============================================================================
 * 親子棋館 v5.0.0 — Fold 7 Tabletop Mode, Eye-Care Time Lock & Family Quest
 * 1. 🔄 茶几面對面桌面模式 (Tabletop 180° Mode for 2P Single-Device Games)
 * 2. 👀 親子護眼時間鎖 (Background-Safe Timer + Auto-Save + 20s Rest + Parent Math)
 * 3. 🌟 每週親子任務與星星獎勵衣櫃 (ISO Week Seed + 4 Board Frames + 6 Titles)
 * ============================================================================ */
(function (FCS) {
  'use strict';

  const QUEST_STORAGE_KEY = 'family_chess_suite_quest_v5';
  const EYECARE_AUTOSAVE_KEY = 'family_chess_suite_eyecare_autosave_v5';

  /* ============================================================================
   * 1. 🔄 FOLD 7 TABLETOP FACE-TO-FACE MODE
   * ============================================================================ */
  const TABLETOP_GAMES = [
    'jungle', 'xiangqi', 'banqi', 'chess', 'go', 'othello', 'gomoku',
    'connect4', 'checkers', 'gobblet', 'dotsboxes', 'memorymatch'
  ];

  function isTabletopEligible(gk, st) {
    const g = gk || FCS.currentGame;
    if (!TABLETOP_GAMES.includes(g)) return false;
    if (FCS.net && FCS.net.isActive()) return false;
    if (st && st.isP2P) return false;
    const cfg = FCS.getGameMode ? FCS.getGameMode(g) : { mode: '2p', playerCount: 2 };
    if (FCS.MULTIPLAYER_GAMES && FCS.MULTIPLAYER_GAMES.includes(g)) {
      const cnt = (st && st.playerCount) || cfg.playerCount || 2;
      if (cnt !== 2) return false;
      if (Array.isArray(cfg.seats)) {
        for (let i = 0; i < 2; i++) if (cfg.seats[i] && cfg.seats[i].type === 'ai') return false;
      }
      return true;
    }
    return cfg.mode === '2p';
  }

  function isTabletopActive(gk, st) {
    const pf = FCS.getPrefs ? FCS.getPrefs() : {};
    return Boolean(pf.tabletopMode && isTabletopEligible(gk, st));
  }

  function toggleTabletopMode() {
    const st = FCS.getActiveState ? FCS.getActiveState() : null;
    if (!isTabletopEligible(FCS.currentGame, st)) {
      FCS.showToast && FCS.showToast('🔄 「面對面模式」適用於單機雙人對弈棋類（請先切換為 2 人真人模式）');
      return false;
    }
    const pf = FCS.getPrefs();
    pf.tabletopMode = !pf.tabletopMode;
    FCS.savePrefs();
    syncTabletopUI();
    if (FCS.audio) FCS.audio.playSfx('select');
    FCS.showToast && FCS.showToast(pf.tabletopMode
      ? '🔄 已開啟「茶几面對面模式」：上方資訊、操作掣與對家棋子已旋轉 180°！'
      : '↩ 已關閉面對面模式，恢復正常單向視角');
    return pf.tabletopMode;
  }

  function syncTabletopUI() {
    const st = FCS.getActiveState ? FCS.getActiveState() : null;
    const eligible = isTabletopEligible(FCS.currentGame, st);
    const active = isTabletopActive(FCS.currentGame, st);
    document.body.classList.toggle('tabletop-mode', active);

    const btn = document.getElementById('btnTabletop');
    if (btn) {
      btn.classList.toggle('btn-tabletop-on', active);
      btn.classList.toggle('hidden', !eligible);
      btn.title = active ? '關閉茶几面對面模式（恢復單向視角）' : '開啟茶几面對面模式（旋轉對家介面與棋子 180°）';
    }
    const p2Bar = document.getElementById('p2TabletopBar');
    if (p2Bar) {
      p2Bar.classList.toggle('hidden', !active);
      const turnText = (document.getElementById('turnText') && document.getElementById('turnText').textContent) || '';
      const p2Turn = document.getElementById('p2TabletopTurn');
      if (p2Turn) p2Turn.textContent = turnText;
      const diceBtn = document.getElementById('btnP2Dice');
      if (diceBtn) {
        const showDice = ['snakesladders', 'ludo', 'hkmonopoly'].includes(FCS.currentGame);
        diceBtn.classList.toggle('hidden', !showDice);
      }
    }
  }

  /* ============================================================================
   * 2. 👀 EYE-CARE TIME LOCK (SILENT AUTO-SAVE + 20s REST + PARENT MATH UNLOCK)
   * ============================================================================ */
  let eyeElapsedSec = 0;
  let eyeTickId = null;
  let eyeRestTimerId = null;
  let eyePaused = false;
  let eyeModalOpen = false;
  let eyeMathAnswer = 56;
  let eyeSaveCallback = null;
  let eyeLobbyCallback = null;

  function getEyeLimitMinutes() {
    const pf = FCS.getPrefs ? FCS.getPrefs() : {};
    if (pf.eyeCareMinutes === undefined) return 20; // Recommended default 20 min
    return Number(pf.eyeCareMinutes) || 0;
  }

  function setEyeLimitMinutes(mins) {
    const pf = FCS.getPrefs();
    pf.eyeCareMinutes = Number(mins) || 0;
    FCS.savePrefs();
    eyeElapsedSec = 0;
    syncEyeCareSettingsUI();
    if (FCS.audio) FCS.audio.playSfx('select');
    FCS.showToast && FCS.showToast(mins > 0 ? `👀 護眼休息提醒已設為每 ${mins} 分鐘` : '👀 護眼休息提醒已關閉');
  }

  function syncEyeCareSettingsUI() {
    const cur = getEyeLimitMinutes();
    document.querySelectorAll('[data-eyecare]').forEach(b => {
      b.classList.toggle('active', Number(b.dataset.eyecare) === cur);
    });
    const statusEl = document.getElementById('eyeCareStatusText');
    if (statusEl) {
      if (cur <= 0) statusEl.textContent = '已關閉';
      else {
        const rem = Math.max(0, cur * 60 - eyeElapsedSec);
        statusEl.textContent = `計時中 · 距離下次休息尚餘 ${FCS.formatDuration(rem)}`;
      }
    }
  }

  function triggerEyeCareRest() {
    if (eyeModalOpen) return;
    eyeModalOpen = true;

    // 1. Silently auto-save current game progress so nothing is ever lost!
    try {
      const st = FCS.getActiveState ? FCS.getActiveState() : null;
      if (st && !st.gameOver) {
        const snap = {
          id: 'eyecare_autosave',
          name: `👀 護眼自動存檔 · ${(FCS.GAME_META[FCS.currentGame] && FCS.GAME_META[FCS.currentGame].short) || FCS.currentGame}`,
          game: FCS.currentGame,
          date: FCS.formatDateNow(),
          moves: Array.isArray(st.history) ? st.history.length : (st.moves || 0),
          modeCfg: JSON.parse(JSON.stringify(FCS.getGameMode(FCS.currentGame))),
          state: FCS.snapshotState(st)
        };
        localStorage.setItem(EYECARE_AUTOSAVE_KEY, JSON.stringify(snap));
        if (eyeSaveCallback) eyeSaveCallback(snap);
      }
    } catch (_) {}

    // 2. Show warm rest modal with 20s far-gaze countdown
    const modal = document.getElementById('eyeCareModal');
    if (!modal) { eyeModalOpen = false; return; }
    document.getElementById('eyeCareMathBox').classList.add('hidden');
    document.getElementById('eyeCareMathInput').value = '';
    modal.classList.add('open');

    if (FCS.audio) {
      FCS.audio.playSfx('badge');
      FCS.audio.speakCantonese('玩咗一陣啦，眼睛休息二十秒，望下遠處風景先啦！', true);
    }

    let left = 20;
    const countEl = document.getElementById('eyeCareCountdown');
    const barEl = document.getElementById('eyeCareProgressBar');
    const updateRestDisp = () => {
      if (countEl) countEl.textContent = left > 0 ? `🌿 遠望倒數：${left} 秒` : '✨ 眼睛休息完成！';
      if (barEl) barEl.style.width = `${((20 - left) / 20) * 100}%`;
    };
    updateRestDisp();
    if (eyeRestTimerId) clearInterval(eyeRestTimerId);
    eyeRestTimerId = setInterval(() => {
      left--;
      updateRestDisp();
      if (left <= 0) {
        clearInterval(eyeRestTimerId);
        eyeRestTimerId = null;
      }
    }, 1000);
  }

  function openParentMathGate() {
    const a = 6 + Math.floor(Math.random() * 4); // 6..9
    const b = 6 + Math.floor(Math.random() * 4); // 6..9
    eyeMathAnswer = a * b;
    document.getElementById('eyeCareMathQ').textContent = `家長心算解鎖：${a} × ${b} = ?`;
    document.getElementById('eyeCareMathInput').value = '';
    document.getElementById('eyeCareMathBox').classList.remove('hidden');
    document.getElementById('eyeCareMathInput').focus();
  }

  function verifyParentMathUnlock() {
    const val = Number((document.getElementById('eyeCareMathInput').value || '').trim());
    if (val === eyeMathAnswer) {
      if (eyeRestTimerId) { clearInterval(eyeRestTimerId); eyeRestTimerId = null; }
      document.getElementById('eyeCareModal').classList.remove('open');
      eyeModalOpen = false;
      // Grant 10 extra minutes before next reminder
      const lim = getEyeLimitMinutes();
      eyeElapsedSec = Math.max(0, lim * 60 - 10 * 60);
      if (FCS.audio) FCS.audio.playSfx('select');
      FCS.showToast && FCS.showToast('✅ 解鎖成功！可繼續遊玩 10 分鐘（棋局已安全保留）');
    } else {
      if (FCS.audio) FCS.audio.playSfx('check');
      FCS.showToast && FCS.showToast('算錯咗少少喎，再心算試多次！');
    }
  }

  function acceptEyeCareRest() {
    if (eyeRestTimerId) { clearInterval(eyeRestTimerId); eyeRestTimerId = null; }
    document.getElementById('eyeCareModal').classList.remove('open');
    eyeModalOpen = false;
    eyeElapsedSec = 0;
    if (FCS.audio) FCS.audio.playSfx('select');
    if (eyeLobbyCallback) eyeLobbyCallback();
    FCS.showToast && FCS.showToast('👀 棋局已自動存檔，休息完隨時返嚟續玩！');
  }

  function startEyeCareTimer(opts = {}) {
    eyeSaveCallback = opts.onAutoSave || null;
    eyeLobbyCallback = opts.onOpenLobby || null;

    document.addEventListener('visibilitychange', () => {
      eyePaused = document.hidden;
    });
    window.addEventListener('blur', () => { eyePaused = true; });
    window.addEventListener('focus', () => { eyePaused = false; });

    if (eyeTickId) clearInterval(eyeTickId);
    eyeTickId = setInterval(() => {
      if (eyePaused || eyeModalOpen) return;
      const lim = getEyeLimitMinutes();
      if (lim <= 0) return;
      eyeElapsedSec++;
      if (eyeElapsedSec >= lim * 60) {
        triggerEyeCareRest();
      }
    }, 1000);
  }

  /* ============================================================================
   * 3. 🌟 WEEKLY FAMILY QUEST & STAR REWARD WARDROBE
   * ============================================================================ */
  const QUEST_POOL = [
    { id: 'q_ludo',     icon: '✈️', title: '親子飛行日',     desc: '與家人或 AI 完成 1 局「飛行棋」',       target: 1, stars: 3, match: (e, m) => e === 'game_complete' && m.game === 'ludo' },
    { id: 'q_puzzle',   icon: '🖼️', title: '解謎小達人',     desc: '破關 1 題「經典數獨」或「數織繪圖」',   target: 1, stars: 3, match: (e, m) => e === 'solo_win' && (m.game === 'sudoku' || m.game === 'nonogram') },
    { id: 'q_hkmono',   icon: '🏙️', title: '維港地產王',     desc: '試玩並完成 1 局「香港地產小富翁」',     target: 1, stars: 4, match: (e, m) => e === 'game_complete' && m.game === 'hkmonopoly' },
    { id: 'q_memory',   icon: '🃏', title: '超級記憶王',     desc: '完成 1 局「親子記憶翻牌對決」',         target: 1, stars: 3, match: (e, m) => e === 'game_complete' && m.game === 'memorymatch' },
    { id: 'q_peg',      icon: '💎', title: '獨立鑽石挑戰',   desc: '完成 1 局「孔明棋／獨立鑽石」',         target: 1, stars: 3, match: (e, m) => (e === 'solo_win' || e === 'game_complete') && m.game === 'pegsolitaire' },
    { id: 'q_p2p',      icon: '📡', title: '雙機同樂拍檔',   desc: '開啟或完成 1 次 QR Code 聯機對戰',      target: 1, stars: 4, match: (e) => e === 'p2p_connected' },
    { id: 'q_classic',  icon: '🏯', title: '經典棋藝切磋',   desc: '完成 1 局象棋／國際象棋／圍棋／鬥獸棋', target: 1, stars: 3, match: (e, m) => e === 'game_complete' && ['xiangqi', 'chess', 'go', 'jungle'].includes(m.game) },
    { id: 'q_party',    icon: '🎲', title: '週末家庭派對',   desc: '完成 2 局任意派對或雙人遊戲',           target: 2, stars: 4, match: (e) => e === 'game_complete' },
    { id: 'q_variety',  icon: '🌟', title: '棋館探險家',     desc: '本週打開體驗 3 款不同遊戲',             target: 3, stars: 2, match: (e) => e === 'game_visit' }
  ];

  const REWARD_FRAMES = [
    { id: 'default',           name: '原木經典', cost: 0,  preview: 'linear-gradient(135deg,#a66c36,#4b2a0f)' },
    { id: 'frame_royal_gold',  name: '👑 皇家金邊', cost: 3,  preview: 'linear-gradient(135deg,#fef08a,#d97706,#78350f)' },
    { id: 'frame_sakura_wood', name: '🌸 櫻花粉木', cost: 5,  preview: 'linear-gradient(135deg,#fbcfe8,#ec4899,#831843)' },
    { id: 'frame_starry_neon', name: '🌌 星空霓虹', cost: 7,  preview: 'linear-gradient(135deg,#38bdf8,#6366f1,#0f172a)' },
    { id: 'frame_jade_bamboo', name: '🎋 翡翠竹韻', cost: 9,  preview: 'linear-gradient(135deg,#6ee7b7,#059669,#064e3b)' }
  ];

  const REWARD_TITLES = [
    { id: 'title_chess_duo',       icon: '👑', name: '棋王拍檔',     cost: 2 },
    { id: 'title_hk_tycoon',       icon: '🏙️', name: '香港地產大亨', cost: 4 },
    { id: 'title_puzzle_phd',      icon: '🧠', name: '解謎小博士',   cost: 4 },
    { id: 'title_memory_king',     icon: '🃏', name: '記憶超人',     cost: 5 },
    { id: 'title_party_star',      icon: '🎉', name: '派對之星',     cost: 6 },
    { id: 'title_master_tactician',icon: '⚔️', name: '全館大宗師',   cost: 8 }
  ];

  function getIsoWeekKey(date = new Date()) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
    return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
  }

  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function pickWeeklyQuests(weekKey) {
    const seed = hashStr(weekKey);
    const idxs = QUEST_POOL.map((_, i) => i);
    // Deterministic shuffle
    let a = seed || 12345;
    for (let i = idxs.length - 1; i > 0; i--) {
      a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
      const j = a % (i + 1);
      const t = idxs[i]; idxs[i] = idxs[j]; idxs[j] = t;
    }
    return idxs.slice(0, 3).map(i => QUEST_POOL[i]);
  }

  let questData = (function loadQuest() {
    try {
      const raw = localStorage.getItem(QUEST_STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return {
      stars: 0,
      weekKey: getIsoWeekKey(),
      progress: {},
      claimed: {},
      visitedThisWeek: [],
      unlockedFrames: ['default'],
      equippedFrame: 'default',
      unlockedTitles: [],
      equippedTitle: ''
    };
  })();

  function ensureCurrentWeek() {
    const wk = getIsoWeekKey();
    if (questData.weekKey !== wk) {
      questData.weekKey = wk;
      questData.progress = {};
      questData.claimed = {};
      questData.visitedThisWeek = [];
      saveQuestData();
    }
  }

  function saveQuestData() {
    try { localStorage.setItem(QUEST_STORAGE_KEY, JSON.stringify(questData)); } catch (_) {}
  }

  function applyEquippedBoardFrame() {
    const fid = questData.equippedFrame || 'default';
    document.body.setAttribute('data-boardframe', fid);
  }

  function getEquippedTitleObj() {
    return REWARD_TITLES.find(t => t.id === questData.equippedTitle) || null;
  }

  function notifyEvent(eventType, meta = {}) {
    ensureCurrentWeek();
    if (eventType === 'game_visit' && meta.game) {
      if (!Array.isArray(questData.visitedThisWeek)) questData.visitedThisWeek = [];
      if (questData.visitedThisWeek.includes(meta.game)) return;
      questData.visitedThisWeek.push(meta.game);
    }
    const active = pickWeeklyQuests(questData.weekKey);
    let changed = false;
    active.forEach(q => {
      if (questData.claimed[q.id]) return;
      if (q.match(eventType, meta)) {
        questData.progress[q.id] = Math.min(q.target, (questData.progress[q.id] || 0) + 1);
        changed = true;
        if (questData.progress[q.id] >= q.target && !questData.claimed[q.id]) {
          questData.claimed[q.id] = true;
          questData.stars = (questData.stars || 0) + q.stars;
          if (FCS.audio) FCS.audio.playSfx('badge');
          if (FCS.fx && FCS.fx.spawnConfetti) FCS.fx.spawnConfetti(36);
          FCS.showToast && FCS.showToast(`🌟 每週任務完成：「${q.title}」獲得 +${q.stars} ⭐！`);
        }
      }
    });
    if (changed) {
      saveQuestData();
      syncLobbyQuestBadge();
    }
  }

  function syncLobbyQuestBadge() {
    ensureCurrentWeek();
    const active = pickWeeklyQuests(questData.weekKey);
    const done = active.filter(q => questData.claimed[q.id]).length;
    const badge = document.getElementById('lobbyQuestBadge');
    if (badge) badge.textContent = `${done}/3`;
    const starEl = document.getElementById('questModalStars');
    if (starEl) starEl.textContent = `⭐ ${questData.stars || 0} 星星`;
  }

  function renderQuestModal(tab = 'quests') {
    ensureCurrentWeek();
    syncLobbyQuestBadge();
    document.querySelectorAll('[data-questtab]').forEach(b => b.classList.toggle('active', b.dataset.questtab === tab));
    document.getElementById('questPanel_quests').classList.toggle('hidden', tab !== 'quests');
    document.getElementById('questPanel_wardrobe').classList.toggle('hidden', tab !== 'wardrobe');

    document.getElementById('questWeekLabel').textContent = `本週週次：${questData.weekKey}（每週一離線自動輪替 3 個親子任務）`;
    const list = document.getElementById('questListBox');
    list.innerHTML = '';
    const active = pickWeeklyQuests(questData.weekKey);
    active.forEach(q => {
      const prog = Math.min(q.target, questData.progress[q.id] || 0);
      const done = Boolean(questData.claimed[q.id]);
      const card = document.createElement('div');
      card.className = `quest-card ${done ? 'done' : ''}`;
      card.innerHTML = `
        <div class="quest-icon">${q.icon}</div>
        <div class="quest-info">
          <div class="quest-name">${q.title} <span class="quest-stars">+${q.stars} ⭐</span></div>
          <div class="quest-desc">${q.desc}</div>
        </div>
        <div class="quest-prog ${done ? 'done' : ''}">${done ? '✅ 完成' : `${prog}/${q.target}`}</div>`;
      list.appendChild(card);
    });

    // Wardrobe: 4 Board Frames
    const fGrid = document.getElementById('wardrobeFramesGrid');
    fGrid.innerHTML = '';
    REWARD_FRAMES.forEach(f => {
      const unlocked = questData.unlockedFrames.includes(f.id);
      const equipped = questData.equippedFrame === f.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `wardrobe-item ${equipped ? 'equipped' : ''} ${unlocked ? 'unlocked' : ''}`;
      btn.innerHTML = `
        <span class="wardrobe-swatch" style="background:${f.preview};"></span>
        <span class="wardrobe-name">${f.name}</span>
        <span class="wardrobe-status">${equipped ? '✅ 使用中' : (unlocked ? '點擊套用' : `⭐ ${f.cost} 解鎖`)}</span>`;
      btn.addEventListener('click', () => {
        if (unlocked) {
          questData.equippedFrame = f.id;
          saveQuestData();
          applyEquippedBoardFrame();
          renderQuestModal('wardrobe');
          if (FCS.audio) FCS.audio.playSfx('select');
          FCS.showToast(`🎨 已換上棋盤邊框：${f.name}`);
        } else if ((questData.stars || 0) >= f.cost) {
          questData.stars -= f.cost;
          questData.unlockedFrames.push(f.id);
          questData.equippedFrame = f.id;
          saveQuestData();
          applyEquippedBoardFrame();
          renderQuestModal('wardrobe');
          if (FCS.audio) FCS.audio.playSfx('badge');
          FCS.showToast(`🎉 成功解鎖並套用邊框：${f.name}！`);
        } else {
          FCS.showToast(`⭐ 星星不足（需要 ${f.cost} ⭐，目前有 ${questData.stars || 0} ⭐）`);
        }
      });
      fGrid.appendChild(btn);
    });

    // Wardrobe: 6 Family Titles
    const tGrid = document.getElementById('wardrobeTitlesGrid');
    tGrid.innerHTML = '';
    REWARD_TITLES.forEach(t => {
      const unlocked = questData.unlockedTitles.includes(t.id);
      const equipped = questData.equippedTitle === t.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `wardrobe-item ${equipped ? 'equipped' : ''} ${unlocked ? 'unlocked' : ''}`;
      btn.innerHTML = `
        <span class="wardrobe-icon">${t.icon}</span>
        <span class="wardrobe-name">${t.name}</span>
        <span class="wardrobe-status">${equipped ? '✅ 佩戴中' : (unlocked ? '點擊佩戴' : `⭐ ${t.cost} 解鎖`)}</span>`;
      btn.addEventListener('click', () => {
        if (unlocked) {
          questData.equippedTitle = equipped ? '' : t.id;
          saveQuestData();
          renderQuestModal('wardrobe');
          if (FCS.audio) FCS.audio.playSfx('select');
          FCS.showToast(questData.equippedTitle ? `🏅 已佩戴稱號：${t.icon} ${t.name}` : '已取消佩戴稱號');
        } else if ((questData.stars || 0) >= t.cost) {
          questData.stars -= t.cost;
          questData.unlockedTitles.push(t.id);
          questData.equippedTitle = t.id;
          saveQuestData();
          renderQuestModal('wardrobe');
          if (FCS.audio) FCS.audio.playSfx('badge');
          FCS.showToast(`🎉 成功解鎖並佩戴稱號：${t.icon} ${t.name}！`);
        } else {
          FCS.showToast(`⭐ 星星不足（需要 ${t.cost} ⭐，目前有 ${questData.stars || 0} ⭐）`);
        }
      });
      tGrid.appendChild(btn);
    });
  }

  function exportQuestBackup() {
    return JSON.parse(JSON.stringify(questData));
  }
  function importQuestBackup(data) {
    if (!data || typeof data !== 'object') return;
    questData = Object.assign(questData, data);
    saveQuestData();
    applyEquippedBoardFrame();
    syncLobbyQuestBadge();
  }

  FCS.tabletop = {
    TABLETOP_GAMES,
    isTabletopEligible,
    isTabletopActive,
    toggleTabletopMode,
    syncTabletopUI
  };

  FCS.eyeCare = {
    getEyeLimitMinutes,
    setEyeLimitMinutes,
    syncEyeCareSettingsUI,
    startEyeCareTimer,
    openParentMathGate,
    verifyParentMathUnlock,
    acceptEyeCareRest
  };

  FCS.quest = {
    notifyEvent,
    syncLobbyQuestBadge,
    renderQuestModal,
    applyEquippedBoardFrame,
    getEquippedTitleObj,
    exportQuestBackup,
    importQuestBackup
  };
})(window.FCS = window.FCS || {});
