/* ============================================================================
 * 親子棋館 v3.2.0 — Core State, 19 Games Metadata, QR P2P Zone, 6P Profiles,
 * Flexible Seats, Party Scoreboard, Badges, Replay & Asset Loader
 * Strictly preserves v1/v2/v3 localStorage keys for seamless Fold 7 upgrades!
 * ============================================================================ */
(function (FCS) {
  'use strict';

  const FONT_STACK = '"PingFang HK", "PingFang TC", -apple-system, BlinkMacSystemFont, "Noto Sans TC", sans-serif';

  const SAVE_STORAGE_KEY = 'family_chess_suite_saves_v1';
  const STATS_STORAGE_KEY = 'family_chess_suite_stats_v2';
  const MODE_STORAGE_KEY = 'family_chess_suite_modes_v2';
  const PROFILE_STORAGE_KEY = 'family_chess_suite_profile_v3';
  const BADGES_STORAGE_KEY = 'family_chess_suite_badges_v3';
  const PREFS_STORAGE_KEY = 'family_chess_suite_prefs_v3';
  const PARTY_SCORE_KEY = 'family_chess_suite_party_v31';

  const SOLO_GAMES = ['solomine', 'solitaire', 'sudoku', 'game2048', 'klotski', 'nonogram', 'pegsolitaire'];

  const ALL_GAME_KEYS = [
    'hkmonopoly', 'nonogram', 'pegsolitaire', 'memorymatch',
    'solomine', 'solitaire', 'sudoku', 'game2048', 'klotski',
    'jungle', 'xiangqi', 'banqi', 'chess', 'go', 'othello', 'gomoku',
    'connect4', 'lostcities', 'dotsboxes', 'checkers',
    'chinesecheckers', 'gobblet', 'snakesladders', 'ludo',
    'battleship', 'guesswho', 'junqi', 'mastermind',
    'uno', 'quickdraw', 'minesweeper'
  ];

  // v5.0.0: All 24 multiplayer/duel games support QR P2P; 7 solo games support Same-Seed QR Race!
  const P2P_GAMES = ALL_GAME_KEYS.filter(k => !SOLO_GAMES.includes(k));
  const MULTI_DEVICE_GAMES = ['hkmonopoly', 'memorymatch', 'chinesecheckers', 'dotsboxes', 'snakesladders', 'ludo', 'uno', 'quickdraw'];
  const FLIP_PERSPECTIVE_GAMES = ['jungle', 'xiangqi', 'banqi', 'chess', 'checkers'];

  const MULTIPLAYER_LIMITS = {
    hkmonopoly:      { min: 2, max: 4 },
    memorymatch:     { min: 1, max: 4 },
    chinesecheckers: { min: 2, max: 6 },
    dotsboxes:       { min: 2, max: 5 },
    snakesladders:   { min: 2, max: 5 },
    ludo:            { min: 2, max: 4 },
    gobblet:         { min: 2, max: 3 },
    uno:             { min: 2, max: 5 },
    quickdraw:       { min: 2, max: 5 }
  };
  const MULTIPLAYER_GAMES = Object.keys(MULTIPLAYER_LIMITS);

  const GAME_META = {
    hkmonopoly:      { icon: '🏙️', short: '香港小富翁', label: '🏙️ 香港地產小富翁', players: '📡 2–4人/AI',    cat: 'party', desc: '20格香港地標＋港鐵快線＋起樓收租＋粵語事件播報', isNew: true, p2p: true },
    nonogram:        { icon: '🖼️', short: '數織繪圖',   label: '🖼️ 數織繪圖 Picross', players: '🎯 單人/同題QR', cat: 'solo',  desc: '5×5親子與10×10經典 · 22款像素彩繪揭曉慶祝', isNew: true, solo: true },
    pegsolitaire:    { icon: '💎', short: '孔明棋',     label: '💎 孔明棋／獨立鑽石', players: '🎯 單人/同題QR', cat: 'solo',  desc: '英式33格實木盤＋立體玉石跳吃 · 獨鑽居中傳奇宗師', isNew: true, solo: true },
    memorymatch:     { icon: '🃏', short: '記憶翻牌',   label: '🃏 親子記憶翻牌對決', players: '📡 1–4人/AI',    cat: 'party', desc: '4大主題卡組（含香港點心）· 3D翻牌與連配Combo加分', isNew: true, p2p: true },
    solomine:        { icon: '💣', short: '經典踩地雷', label: '💣 經典踩地雷',   players: '🎯 單人/同題QR', cat: 'solo', desc: '7×7至16×30四難度 · 首擊必安全＋長按插旗＋邏輯提示', solo: true },
    solitaire:       { icon: '🃏', short: '紙牌接龍',   label: '🃏 經典紙牌接龍', players: '🎯 單人/同題QR', cat: 'solo', desc: '翻1張/翻3張 · 點擊自動飛牌＋一鍵收牌彈跳慶祝', isNew: true, solo: true },
    sudoku:          { icon: '🔢', short: '經典數獨',   label: '🔢 經典數獨',     players: '🎯 單人/同題QR', cat: 'solo', desc: '4×4/6×6/9×9保證唯一解 · 鉛筆筆記＋衝突紅框提示', isNew: true, solo: true },
    game2048:        { icon: '🧊', short: '2048 寶石',  label: '🧊 2048 寶石方塊', players: '🎯 單人/同題QR', cat: 'solo', desc: '4×4與5×5立體寶石滑動合併 · 每局3次救命撤銷', isNew: true, solo: true },
    klotski:         { icon: '🧩', short: '華容道拼圖', label: '🧩 滑塊／華容道', players: '🎯 單人/同題QR', cat: 'solo', desc: '3×3/4×4數字滑塊 ＋ 10關三國華容道（含橫刀立馬）', isNew: true, solo: true },
    uno:             { icon: '🃏', short: '彩虹接龍', label: '🃏 彩虹接龍牌', players: '📡 2–5人聯機/AI', cat: 'party', desc: '簡易 UNO 親子版 · +2/跳過/反轉/萬能變色', p2p: true },
    quickdraw:       { icon: '🎨', short: '你畫我估', label: '🎨 你畫我估',   players: '📡 2–5人多機',   cat: 'p2p', desc: '125+ 港式離線詞庫 · 實時畫筆同步＋4選1搶答', isNew: true, p2p: true },
    minesweeper:     { icon: '💣', short: '掃雷對決', label: '💣 掃雷大對決', players: '📡 雙機 / AI',   cat: 'p2p', desc: '9×9 藏寶雷區 · 輪流掘地得分與插旗排雷', isNew: true, p2p: true },
    battleship:      { icon: '🚢', short: '海戰棋',   label: '🚢 經典海戰棋', players: '📡 雙機 / AI',   cat: 'p2p', desc: '雙雷達海域秘密佈艦 · 開砲擊沉軍艦', p2p: true },
    guesswho:        { icon: '🕵️', short: '猜猜是誰', label: '🕵️ 猜猜我是誰', players: '📡 雙機 / AI',   cat: 'p2p', desc: '24張手繪角色卡 · 提問排除終極指認', p2p: true },
    junqi:           { icon: '🎖️', short: '陸戰軍棋', label: '🎖️ 迷你陸戰棋', players: '📡 雙機 / AI',   cat: 'p2p', desc: '6×8 暗棋秘密排陣 · 司令炸彈工兵排雷', p2p: true },
    mastermind:      { icon: '🔐', short: '破譯密碼', label: '🔐 密碼破譯',   players: '📡 雙機 / AI',   cat: 'p2p', desc: '雙人互設彩珠密碼 · 黑白釘推理對決', p2p: true },
    lostcities:      { icon: '🏛️', short: '失落城市', label: '🏛️ 失落城市',   players: '📡 雙機 / AI',   cat: 'p2p', desc: '五大古文明實景油畫 · 雙機長開手牌對戰', p2p: true },
    chinesecheckers: { icon: '⭐', short: '中國跳棋', label: '⭐ 中國跳棋',   players: '📡 2–6人/食棋',  cat: 'party', desc: '六角星波子棋 · 支援競速與💥連食模式', p2p: true },
    dotsboxes:       { icon: '🟦', short: '點格棋',   label: '🟦 點格棋',     players: '📡 2–5人/AI',    cat: 'party', desc: '連線圍格再行 · 4–5人自動擴大棋盤', p2p: true },
    snakesladders:   { icon: '🎲', short: '蛇梯棋',   label: '🎲 蛇梯棋',     players: '📡 2–5人/AI',    cat: 'party', desc: '3D 擲骰冒險 · 爬梯飛升與彩蛇滑落', p2p: true },
    ludo:            { icon: '✈️', short: '飛行棋',   label: '✈️ 飛行棋',     players: '📡 2–4人/AI',    cat: 'party', desc: '快節奏 2 機衝線 · 同色飛躍與撞機', p2p: true },
    gobblet:         { icon: '🪆', short: '大食細',   label: '🪆 大食細',     players: '📡 2–3人/AI',    cat: 'party', desc: '大中細立體冚食 · 記憶與空間反轉', p2p: true },
    jungle:          { icon: '🦁', short: '鬥獸棋',   label: '🦁 鬥獸棋',     players: '📡 2人/AI',      cat: 'classic', desc: '手繪叢林動物 · 鼠食象與跳河', p2p: true },
    xiangqi:         { icon: '🏯', short: '中國象棋', label: '🏯 中國象棋',   players: '📡 2人/AI',      cat: 'classic', desc: '紅木雕花 · 聯機自動正向視角', p2p: true },
    banqi:           { icon: '🎴', short: '盲棋',     label: '🎴 盲棋',       players: '📡 2人/AI',      cat: 'classic', desc: '4×8 暗棋翻牌 · 隔山打牛', p2p: true },
    chess:           { icon: '♟️', short: '國際象棋', label: '♟️ 國際象棋',   players: '📡 2人/AI',      cat: 'classic', desc: '立體 Staunton · 聯機自動正向視角', p2p: true },
    go:              { icon: '⚫', short: '圍棋',     label: '⚫ 圍棋',       players: '📡 2人/AI',      cat: 'classic', desc: '9/13/19 路日式榧木 · 自動點目', p2p: true },
    othello:         { icon: '⚪', short: '黑白棋',   label: '⚪ 黑白棋',     players: '📡 2人/AI',      cat: 'classic', desc: '翡翠絲絨 · 夾擊 3D 連鎖翻轉', p2p: true },
    gomoku:          { icon: '⭕', short: '五子棋',   label: '⭕ 五子棋',     players: '📡 2人/AI',      cat: 'classic', desc: '15×15 榧木連珠 · 5 級算路', p2p: true },
    connect4:        { icon: '🔴', short: '四子棋',   label: '🔴 四子棋',     players: '📡 2人/AI',      cat: 'classic', desc: '7×6 重力落棋 · 2 分鐘快節奏', p2p: true },
    checkers:        { icon: '👑', short: '西洋跳棋', label: '👑 西洋跳棋',   players: '📡 2人/AI',      cat: 'classic', desc: '強制跳食連跳 · 底線加冕王棋', p2p: true }
  };

  const LOBBY_TABS = [
    {
      key: 'solo',
      tabLabel: '🎯 單人精選',
      sections: [
        { title: '🎯 單人經典精選（離線紀錄 · 同題 QR 競速 · 每日挑戰）', keys: ['nonogram', 'pegsolitaire', 'solomine', 'solitaire', 'sudoku', 'game2048', 'klotski'] },
        { title: '🤖 熱門單人挑戰電腦 AI 推薦', keys: ['xiangqi', 'chess', 'go', 'lostcities', 'battleship'] }
      ]
    },
    {
      key: 'duel',
      tabLabel: '⚔️ 雙人對決',
      sections: [
        { title: '⚔️ 經典雙人棋藝（茶几面對面 180° ／ AI ／ QR 雙機正向視角）', keys: ['xiangqi', 'chess', 'go', 'gomoku', 'othello', 'jungle', 'checkers', 'banqi', 'connect4'] },
        { title: '🕵️ 雙機暗棋與策略對決（掃 QR Code 各自睇牌）', keys: ['lostcities', 'battleship', 'guesswho', 'junqi', 'mastermind', 'minesweeper'] }
      ]
    },
    {
      key: 'party',
      tabLabel: '👨‍👩‍👧‍👦 多人派對',
      sections: [
        { title: '👨‍👩‍👧‍👦 多人親子派對（1–6人 · QR 多機互通 ＋ AI 補位）', keys: ['hkmonopoly', 'memorymatch', 'ludo', 'snakesladders', 'chinesecheckers', 'gobblet', 'dotsboxes', 'uno', 'quickdraw'] }
      ]
    }
  ];

  const LOBBY_CATEGORIES = [
    { key: 'solo',    title: '🎯 單人經典精選（同題 QR 競速 · 每日挑戰）', keys: ['solomine', 'solitaire', 'sudoku', 'game2048', 'klotski'] },
    { key: 'p2p',     title: '📡 多機互動與隱藏資訊專區（掃 QR Code 即玩 · 2–5人）', keys: ['uno', 'quickdraw', 'minesweeper', 'battleship', 'guesswho', 'junqi', 'mastermind', 'lostcities'] },
    { key: 'party',   title: '👨‍👩‍👧‍👦 多人親子派對（2–6人 · 支援 QR 多機＋AI補位）',    keys: ['chinesecheckers', 'dotsboxes', 'snakesladders', 'ludo', 'gobblet'] },
    { key: 'classic', title: '⚔️ 經典雙人對決（同機面對面 ／ AI ／ QR雙機正向視角）', keys: ['jungle', 'xiangqi', 'banqi', 'chess', 'go', 'othello', 'gomoku', 'connect4', 'checkers'] }
  ];

  const AI_LEVELS = {
    1: { lv: 1, name: '初學／幼稚園', short: '初學', age: '4–6歲' },
    2: { lv: 2, name: '小學級',       short: '小學', age: '7–12歲' },
    3: { lv: 3, name: '中學級',       short: '中學', age: '13–18歲' },
    4: { lv: 4, name: '大學級',       short: '大學', age: '19–22歲' },
    5: { lv: 5, name: '成人大師',     short: '大師', age: '專業級' }
  };

  const AVATARS = ['👨', '👩', '👦', '👧', '🦊', '🐼', '🦁', '🐯', '🐰', '🧭', '👑', '🚀'];

  const BADGE_DEFS = [
    { id: 'first_win',         icon: '🏆', name: '初試啼聲',     desc: '完成並勝出任何一局棋賽' },
    { id: 'beat_ai',           icon: '🤖', name: '智勝電腦',     desc: '喺對戰電腦模式擊敗 AI' },
    { id: 'master_slayer',     icon: '👑', name: '大師剋星',     desc: '成功擊敗 Lv.5 成人大師 AI' },
    { id: 'p2p_captain',       icon: '📡', name: '雙機聯機拍檔', desc: '透過 QR Code 雙機連線對戰' },
    { id: 'admiral_win',       icon: '🚢', name: '海軍上將',     desc: '經典海戰棋擊沉敵方全數軍艦' },
    { id: 'detective_win',     icon: '🕵️', name: '神探福爾摩斯', desc: '猜猜我是誰成功指認神秘人物' },
    { id: 'general_win',       icon: '🎖️', name: '陸戰統帥',     desc: '迷你陸戰軍棋成功奪取敵方軍旗' },
    { id: 'codebreaker_win',   icon: '🔐', name: '密碼破譯王',   desc: '密碼破譯大師成功破解彩色密碼' },
    { id: 'uno_master',        icon: '🃏', name: 'UNO 彩虹冠軍', desc: '彩虹接龍牌率先出清手牌勝出' },
    { id: 'picasso_artist',    icon: '🎨', name: '靈魂小畫家',   desc: '你畫我估贏得一局畫猜積分賽' },
    { id: 'minesweeper_ace',   icon: '💣', name: '拆彈專家',     desc: '掃雷大對決以高分勝出' },
    { id: 'rat_eats_elephant', icon: '🐭', name: '鼠食象奇蹟',   desc: '鬥獸棋用老鼠食掉敵方大象' },
    { id: 'xiangqi_mate',      icon: '🏯', name: '絕殺將死',     desc: '中國象棋贏得一局勝利' },
    { id: 'chess_promote',     icon: '♕',  name: '升變加冕',     desc: '國際象棋小兵到達底線升變' },
    { id: 'lc_explorer',       icon: '🏛️', name: '黃金探險家',   desc: '失落的城市單局突破 60 分' },
    { id: 'lc_master',         icon: '💎', name: '失落傳奇',     desc: '失落的城市破 100 分或單列滿 8 張' },
    { id: 'multi_jump',        icon: '⚡', name: '連跳大師',     desc: '西洋跳棋或中國跳棋施展多連跳／連食' },
    { id: 'cc_capture_king',   icon: '💥', name: '波子食棋王',   desc: '波子棋食棋模式贏得一局勝利' },
    { id: 'gobble_king',       icon: '🪆', name: '大食細高手',   desc: '大食細井字棋成功連成三子勝出' },
    { id: 'lucky_ladder',      icon: '🪜', name: '步步高陞',     desc: '奇幻蛇梯大冒險率先衝線奪冠' },
    { id: 'ludo_ace',          icon: '✈️', name: '王牌機師',     desc: '迷你親子飛行棋率先雙機返航奪冠' },
    { id: 'three_player',      icon: '👨‍👩‍👦', name: '親子同樂',     desc: '完成一局 3–6 人多人派對對戰' },
    { id: 'all_rounder',       icon: '🌟', name: '棋藝全才',     desc: '體驗過至少 5 款不同棋類' },
    { id: 'saver',             icon: '💾', name: '棋譜收藏家',   desc: '使用存檔功能保存一局棋局' },
    { id: 'daily_champ',       icon: '📅', name: '每日打卡達人', desc: '完成一次「每日挑戰」離線固定種子關卡' },
    { id: 'solo_mine_ace',     icon: '💣', name: '排雷神手',     desc: '經典踩地雷成功清場通關' },
    { id: 'solo_solitaire_ace',icon: '🃏', name: '接龍大師',     desc: '經典紙牌接龍收齊 52 張撲克牌' },
    { id: 'solo_sudoku_ace',   icon: '🔢', name: '數獨神算',     desc: '成功破解一局經典數獨' },
    { id: 'solo_2048_ace',     icon: '🧊', name: '2048 寶石王',  desc: '2048 寶石方塊成功合成 2048 方塊' },
    { id: 'solo_klotski_ace',  icon: '🧩', name: '華容道智聖',   desc: '完成滑塊拼圖或助曹操逃出華容道' },
    { id: 'hk_tycoon_win',     icon: '🏙️', name: '維港地產大亨', desc: '香港地產小富翁勝出成為全港首富' },
    { id: 'nono_artist',       icon: '🖼️', name: '像素繪圖師',   desc: '成功解開一幅數織繪圖彩繪作品' },
    { id: 'peg_grandmaster',   icon: '💎', name: '獨立鑽石宗師', desc: '孔明棋通關至只剩最後 1 粒寶石' },
    { id: 'memory_combo_ace',  icon: '🃏', name: '記憶閃電俠',   desc: '親子記憶翻牌對決勝出或達成連配 Combo' }
  ];

  const GAME_TIPS = {
    hkmonopoly:      '擲骰子遊走 20 格香港地標！買地、升級起 3 層立體小樓、搭港鐵快線過海，支援「20 回合總資產最高」與「破產淘汰賽」兩種模式！',
    nonogram:        '根據左邊與上方嘅數字線索填滿方格！可一鍵切換「⬛ 填色／❌ 標叉」兼支援滑動連填，完成整幅畫即揭曉彩色像素插畫！',
    pegsolitaire:    '點擊寶石再點發光空位，隔 1 粒水平或垂直跳吃！終極目標係剩低最後 1 粒寶石居中獲得「👑 傳奇宗師」評級！',
    memorymatch:     '翻開兩張相同圖案即可得分並觸發連配 Combo 加分！上方可切換 4 套主題（動物／香港點心／交通／太空）及 1–4 人／AI 模式！',
    solomine:        '點擊安全格掘開，可按下方切換「⛏️ 掘開／🚩 插旗」或長按直接插旗！點已翻開嘅數字可一鍵展開周圍，點頂部「📡 聯機」可出同題 QR Code 比拼！',
    solitaire:       '點一下翻開嘅牌就會自動飛去最佳位置！全部翻開後可按「✨ 一鍵自動收牌」睇經典紙牌彈跳慶祝動畫！',
    sudoku:          '點擊空格再點下方數字填入，支援「✏️ 鉛筆筆記」紀錄候選數、即時衝突紅框提醒與 💡 邏輯講解提示！',
    game2048:        '喺棋盤上下左右滑動（或用下方方向掣／鍵盤方向鍵）合併相同寶石，每局有 3 次「↩️ 救命撤銷」！',
    klotski:         '下方可切換 3×3／4×4 數字滑塊拼圖，或挑戰 10 關經典三國華容道（幫「曹操」從下方出口逃脫），點擊或拖曳木塊即可滑動！',
    uno:             '打出同色或同數字／功能牌（+2、跳過、反轉、🌈變色），冇牌可出按中央牌庫抽 1 張！剩 1 張牌自動高呼 UNO！支援 2–5 人多機或對電腦 AI！',
    quickdraw:       '內置 125+ 港式生活詞庫！畫家喺畫布作畫，其他玩家點 4 選 1 快捷掣或輸入答案搶答！支援 2–5 部手機掃 QR Code 即時同步筆畫！',
    minesweeper:     '輪流點擊藏寶雷區揭格：安全格加分並顯示周圍地雷數，可切換 🚩 插旗標記，踩中地雷會爆炸扣分兼換人！',
    battleship:      '先喺下方海域擺好 5 艘軍艦（可按「🎲 隨機佈艦」或點軍艦移動／旋轉），按「✅ 準備就緒」後點上方敵方雷達開砲！支援📡雙機掃 QR Code 對戰！',
    guesswho:        '雙方各自秘密抽定 1 位角色。點擊下方快捷是非題發問，再點角色卡反低排除，鎖定目標後按「🎯 終極指認」！',
    junqi:           '開局先喺我方半場排好秘密陣型（點 2 格交換或「🎲 隨機排陣」），按「✅ 確認出兵」後移動棋子碰撞揭曉大小，奪取敵方軍旗即勝！',
    mastermind:      '先設好你嘅 4 粒秘密彩珠密碼（按「✅ 鎖定密碼」），輪流揀 4 色猜對手密碼：⚫黑釘＝色位全對，⚪白釘＝色對位錯！',
    jungle:          '點擊己方動物再點發光格行棋。記住：老鼠(1)可落河兼食大象(8)，獅虎可以跳過無老鼠嘅河道！',
    xiangqi:         '點擊紅棋或黑棋行棋，將帥唔可以直線照面。卡關隨時按上方「💡」睇大師級建議！',
    banqi:           '點擊任何蓋住嘅暗棋翻開，第一步翻出嘅顏色歸你；炮可以隔一隻棋食對面任何敵棋！',
    chess:           '支援王車易位、吃過路兵，小兵衝到底線仲可以自選升變皇后／車／象／馬！',
    go:              '點擊交叉點落子，圍死對手無氣即可提子；雙方連續按「虛手」即自動點目分勝負！',
    othello:         '點擊有圓圈提示嘅格仔落子，夾住對方棋子會全部翻轉成你嘅顏色，搶佔四角最著數！',
    gomoku:          '點擊交叉點落子，率先喺橫、直或斜向連成 5 隻同色棋子就贏！',
    connect4:        '點擊第 1–7 列任何位置投入棋子，棋子會自動跌落最底，最快連成四子即勝！',
    lostcities:      '每回合先揀 1 張手牌「投入探險列（嚴格遞增、🤝放最先）」或「棄牌」，再抽 1 張新牌！支援📡雙機掃碼各自長開手牌對戰！',
    dotsboxes:       '點擊兩點間虛線連線，圍成格仔得分再行！支援 2–5 人真人／電腦混搭，4–5人自動擴大棋盤。',
    checkers:        '斜向前走一格，有得跳食就必須食（支援連跳！），到達底線變身 👑 王棋前後通殺。',
    chinesecheckers: '上方可切換「🏁 競速」或「💥 食棋」模式，並按頂部模式掣自由設定 2–6 人真人／電腦座位！',
    gobblet:         '點下方備用棋（大／中／細）或場上己方棋，大棋可以直接「冚住」細棋！最快連成 3 隻即贏。',
    snakesladders:   '按「🎲 擲骰子」前進！踩中木梯飛升、踩中蛇滑落，擲 6 賞多擲一次！支援 2–5 人混搭 AI。',
    ludo:            '按「🎲 擲骰子」起飛（擲 5 或 6 可由基地起飛）！停喺同色格可「✈️ 同色飛躍」，撞到敵機可送佢返基地！'
  };

  function loadJSON(key, fallback) {
    try { const raw = localStorage.getItem(key); if (raw) return JSON.parse(raw); } catch (_) {}
    return fallback;
  }
  function saveJSON(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch (_) { return false; }
  }
  function makeDefaultSeats(maxCount) {
    const seats = [];
    for (let i = 0; i < maxCount; i++) seats.push({ type: 'human', aiLevel: 2 });
    return seats;
  }

  let gameModes = (function () {
    const saved = loadJSON(MODE_STORAGE_KEY, {});
    const merged = {};
    ALL_GAME_KEYS.forEach(k => {
      const lim = MULTIPLAYER_LIMITS[k];
      const defaultMode = ['battleship', 'guesswho', 'junqi', 'mastermind', 'minesweeper'].includes(k) ? 'ai' : '2p';
      const base = {
        mode: defaultMode,
        aiLevel: 2,
        firstMover: 'human',
        playerCount: (k === 'uno') ? 3 : 2,
        ccRuleMode: 'race',
        seats: lim ? makeDefaultSeats(lim.max) : null
      };
      if (lim && k === 'uno' && !saved[k]) {
        base.seats[1].type = 'ai';
        base.seats[2].type = 'ai';
      }
      const prev = saved[k] || {};
      merged[k] = Object.assign({}, base, prev);
      if (lim) {
        if (!Array.isArray(merged[k].seats) || merged[k].seats.length < lim.max) {
          const defSeats = makeDefaultSeats(lim.max);
          if (Array.isArray(prev.seats)) {
            prev.seats.forEach((s, idx) => { if (idx < lim.max && s) defSeats[idx] = { type: s.type === 'ai' ? 'ai' : 'human', aiLevel: Number(s.aiLevel) || 2 }; });
          } else if (prev.mode === 'ai') {
            defSeats[1] = { type: 'ai', aiLevel: Number(prev.aiLevel) || 2 };
          }
          merged[k].seats = defSeats;
        }
        merged[k].playerCount = Math.max(lim.min, Math.min(lim.max, Number(merged[k].playerCount) || 2));
      }
    });
    return merged;
  })();

  let profiles = Object.assign({
    p1: { name: '玩家一', avatar: '🦊' },
    p2: { name: '玩家二', avatar: '🐼' },
    p3: { name: '玩家三', avatar: '🦁' },
    p4: { name: '玩家四', avatar: '🐯' },
    p5: { name: '玩家五', avatar: '🐰' },
    p6: { name: '玩家六', avatar: '🚀' }
  }, loadJSON(PROFILE_STORAGE_KEY, {}));

  let prefs = Object.assign({
    theme: 'warm-wood',
    animationsEnabled: true,
    chessPieceStyle: '3d',
    voiceEnabled: true,
    turnTimeLimitSec: 0,
    tabletopMode: false,
    eyeCareMinutes: 20,
    tipsDismissed: {},
    tipsGlobalOff: false,
    visitedGames: ['jungle'],
    favoriteGames: ['ludo', 'snakesladders', 'solomine', 'solitaire'],
    recentGames: ['solomine', 'solitaire', 'sudoku', 'ludo', 'snakesladders']
  }, loadJSON(PREFS_STORAGE_KEY, {}));

  function toggleFavoriteGame(gk) {
    if (!Array.isArray(prefs.favoriteGames)) prefs.favoriteGames = [];
    const idx = prefs.favoriteGames.indexOf(gk);
    if (idx >= 0) prefs.favoriteGames.splice(idx, 1);
    else prefs.favoriteGames.unshift(gk);
    savePrefs();
    return idx < 0;
  }

  let unlockedBadges = loadJSON(BADGES_STORAGE_KEY, {});
  let partyBoard = Object.assign({ enabled: true, scores: {}, history: [] }, loadJSON(PARTY_SCORE_KEY, {}));

  function saveGameModes() { saveJSON(MODE_STORAGE_KEY, gameModes); }
  function saveProfiles() { saveJSON(PROFILE_STORAGE_KEY, profiles); }
  function savePrefs() { saveJSON(PREFS_STORAGE_KEY, prefs); }
  function saveBadges() { saveJSON(BADGES_STORAGE_KEY, unlockedBadges); }
  function savePartyBoard() { saveJSON(PARTY_SCORE_KEY, partyBoard); }

  function getGameMode(gk) {
    gk = gk || FCS.currentGame;
    if (!gameModes[gk]) {
      const lim = MULTIPLAYER_LIMITS[gk];
      const defaultMode = ['battleship', 'guesswho', 'junqi', 'mastermind'].includes(gk) ? 'ai' : '2p';
      gameModes[gk] = { mode: defaultMode, aiLevel: 2, firstMover: 'human', playerCount: 2, ccRuleMode: 'race', seats: lim ? makeDefaultSeats(lim.max) : null };
    }
    return gameModes[gk];
  }

  function applyTheme(themeKey) {
    prefs.theme = themeKey || 'warm-wood';
    document.body.setAttribute('data-theme', prefs.theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.content = prefs.theme === 'dark-eye' ? '#0f1622' : (prefs.theme === 'forest' ? '#142419' : '#24160e');
    savePrefs();
  }

  function unlockBadge(badgeId) {
    if (!badgeId || unlockedBadges[badgeId]) return false;
    const def = BADGE_DEFS.find(b => b.id === badgeId);
    if (!def) return false;
    unlockedBadges[badgeId] = { ts: Date.now() };
    saveBadges();
    if (FCS.audio) FCS.audio.playSfx('badge');
    if (FCS.showToast) FCS.showToast(`🏅 解鎖成就：${def.icon} ${def.name}！`);
    if (FCS.fx && FCS.fx.spawnConfetti) FCS.fx.spawnConfetti(28);
    return true;
  }

  function trackGameVisited(gk) {
    if (!Array.isArray(prefs.visitedGames)) prefs.visitedGames = [];
    if (!prefs.visitedGames.includes(gk)) {
      prefs.visitedGames.push(gk);
      if (prefs.visitedGames.length >= 5) unlockBadge('all_rounder');
    }
    if (!Array.isArray(prefs.recentGames)) prefs.recentGames = [];
    prefs.recentGames = [gk, ...prefs.recentGames.filter(x => x !== gk)].slice(0, 5);
    savePrefs();
  }

  function recordPartyWin(gk, winnerKey, winnerName, winnerAvatar) {
    if (!partyBoard.enabled || !winnerKey || winnerKey === 'draw') return;
    if (!partyBoard.scores[winnerKey]) partyBoard.scores[winnerKey] = { name: winnerName, avatar: winnerAvatar, wins: 0 };
    partyBoard.scores[winnerKey].name = winnerName;
    partyBoard.scores[winnerKey].avatar = winnerAvatar;
    partyBoard.scores[winnerKey].wins += 1;
    partyBoard.history.unshift({
      game: GAME_META[gk] ? GAME_META[gk].short : gk,
      winner: `${winnerAvatar} ${winnerName}`,
      time: formatDateNow().slice(11, 16)
    });
    if (partyBoard.history.length > 15) partyBoard.history.length = 15;
    savePartyBoard();
  }

  function resetPartyBoard() { partyBoard.scores = {}; partyBoard.history = []; savePartyBoard(); }

  // Portable-HTML hook: if window.__FCS_INLINE_ASSETS__ is injected by build_portable_html.py, use base64 Data URIs!
  const ASSET_MANIFEST = Object.assign({
    lc_yellow: 'assets/lc_yellow.jpg',
    lc_blue:   'assets/lc_blue.jpg',
    lc_white:  'assets/lc_white.jpg',
    lc_green:  'assets/lc_green.jpg',
    lc_red:    'assets/lc_red.jpg',
    j_8: 'assets/j_8.jpg', j_7: 'assets/j_7.jpg', j_6: 'assets/j_6.jpg', j_5: 'assets/j_5.jpg',
    j_4: 'assets/j_4.jpg', j_3: 'assets/j_3.jpg', j_2: 'assets/j_2.jpg', j_1: 'assets/j_1.jpg',
    // v4.0.0 Real-scene Board & Tabletop WebP Textures
    board_ludo:       'assets/board_ludo.webp',
    board_snakes:     'assets/board_snakes.webp',
    board_lostcities: 'assets/board_lostcities.webp',
    board_jungle:     'assets/board_jungle.webp',
    tex_wood_kaya:    'assets/tex_wood_kaya.webp',
    tex_felt_emerald: 'assets/tex_felt_emerald.webp',
    tex_marble:       'assets/tex_marble.webp',
    board_radar:      'assets/board_radar.webp',
    board_tactical:   'assets/board_tactical.webp',
    // v4.0.0 Switch/PS5 Lobby Box-Art Covers (22 games)
    cover_uno:             'assets/cover_uno.webp',
    cover_quickdraw:       'assets/cover_quickdraw.webp',
    cover_minesweeper:     'assets/cover_minesweeper.webp',
    cover_battleship:      'assets/cover_battleship.webp',
    cover_guesswho:        'assets/cover_guesswho.webp',
    cover_junqi:           'assets/cover_junqi.webp',
    cover_mastermind:      'assets/cover_mastermind.webp',
    cover_lostcities:      'assets/cover_lostcities.webp',
    cover_chinesecheckers: 'assets/cover_chinesecheckers.webp',
    cover_dotsboxes:       'assets/cover_dotsboxes.webp',
    cover_snakesladders:   'assets/cover_snakesladders.webp',
    cover_ludo:            'assets/cover_ludo.webp',
    cover_gobblet:         'assets/cover_gobblet.webp',
    cover_jungle:          'assets/cover_jungle.webp',
    cover_xiangqi:         'assets/cover_xiangqi.webp',
    cover_banqi:           'assets/cover_banqi.webp',
    cover_chess:           'assets/cover_chess.webp',
    cover_go:              'assets/cover_go.webp',
    cover_othello:         'assets/cover_othello.webp',
    cover_gomoku:          'assets/cover_gomoku.webp',
    cover_connect4:        'assets/cover_connect4.webp',
    cover_checkers:        'assets/cover_checkers.webp',
    // v4.1.0 5 Solo Classic Box-Art Covers
    cover_solomine:        'assets/cover_solomine.webp',
    cover_solitaire:       'assets/cover_solitaire.webp',
    cover_sudoku:          'assets/cover_sudoku.webp',
    cover_game2048:        'assets/cover_game2048.webp',
    cover_klotski:         'assets/cover_klotski.webp',
    // v5.0.0 4 New Flagship Game Covers & HK Monopoly Victoria Harbour Board Art
    board_hkmonopoly:      'assets/board_hkmonopoly.webp',
    cover_hkmonopoly:      'assets/cover_hkmonopoly.webp',
    cover_nonogram:        'assets/cover_nonogram.webp',
    cover_pegsolitaire:    'assets/cover_pegsolitaire.webp',
    cover_memorymatch:     'assets/cover_memorymatch.webp'
  }, window.__FCS_INLINE_ASSETS__ || {});

  const loadedImages = {};
  function preloadAssets() {
    Object.keys(ASSET_MANIFEST).forEach(key => {
      if (key.startsWith('cover_')) return; // Lobby covers lazy-load cleanly in <img> tags
      const img = new Image(); img.decoding = 'async';
      img.onload = () => { loadedImages[key] = img; };
      img.src = ASSET_MANIFEST[key];
    });
  }
  function getAsset(key) {
    const img = loadedImages[key];
    return (img && img.complete && img.naturalWidth > 0) ? img : null;
  }
  function getAssetUrl(key) {
    return ASSET_MANIFEST[key] || '';
  }
  function drawCoverImage(c2d, img, x, y, w, h, alpha = 1) {
    if (!img || !img.naturalWidth || !img.naturalHeight) return false;
    c2d.save();
    if (alpha < 1) c2d.globalAlpha = alpha;
    c2d.beginPath(); c2d.rect(x, y, w, h); c2d.clip();
    const iw = img.naturalWidth, ih = img.naturalHeight;
    const sc = Math.max(w / iw, h / ih);
    const dw = iw * sc, dh = ih * sc;
    c2d.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    c2d.restore();
    return true;
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }
  function formatDateNow() {
    const d = new Date(), p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  function drawRoundedRect(c2d, x, y, w, h, rad) {
    const rr = Math.min(rad, w / 2, h / 2);
    c2d.beginPath(); c2d.moveTo(x + rr, y); c2d.arcTo(x + w, y, x + w, y + h, rr);
    c2d.arcTo(x + w, y + h, x, y + h, rr); c2d.arcTo(x, y + h, x, y, rr); c2d.arcTo(x, y, x + w, y, rr); c2d.closePath();
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('toastMsg'); if (!el) return;
    el.textContent = msg; el.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 3200);
  }

  function snapshotState(st) {
    const copy = { ...st };
    delete copy.history; delete copy.replayFrames; delete copy.selectedId;
    delete copy.selectedCardId; delete copy.selectedReserve; delete copy.validMoves;
    return JSON.parse(JSON.stringify(copy));
  }
  function initReplay(st) { st.replayFrames = [snapshotState(st)]; }
  function pushReplayFrame(st) {
    if (!Array.isArray(st.replayFrames)) st.replayFrames = [];
    st.replayFrames.push(snapshotState(st));
    if (st.replayFrames.length > 300) st.replayFrames.shift();
  }

  function readSaves() { return loadJSON(SAVE_STORAGE_KEY, []); }
  function writeSaves(list) { return saveJSON(SAVE_STORAGE_KEY, list); }
  function readStats() { return loadJSON(STATS_STORAGE_KEY, {}); }
  function writeStats(obj) { return saveJSON(STATS_STORAGE_KEY, obj); }

  function recordGameResult(gk, winSlot, st, hasAnyAI, aiMaxLv) {
    const stats = readStats();
    if (!stats[gk]) stats[gk] = { aiWin: 0, aiLoss: 0, aiDraw: 0, p2Games: 0 };
    if (MULTIPLAYER_GAMES.includes(gk) && st && st.playerCount >= 3) unlockBadge('three_player');
    if (FCS.net && FCS.net.isActive()) unlockBadge('p2p_captain');

    if (hasAnyAI) {
      if (winSlot === 'p1') {
        stats[gk].aiWin++; unlockBadge('first_win'); unlockBadge('beat_ai');
        if (aiMaxLv === 5) unlockBadge('master_slayer');
      } else if (winSlot === 'draw') stats[gk].aiDraw++;
      else stats[gk].aiLoss++;
    } else {
      stats[gk].p2Games++;
      if (winSlot !== 'draw') unlockBadge('first_win');
    }

    if (winSlot !== 'draw' && (winSlot === 'p1' || !hasAnyAI)) {
      if (gk === 'xiangqi') unlockBadge('xiangqi_mate');
      if (gk === 'gobblet') unlockBadge('gobble_king');
      if (gk === 'snakesladders') unlockBadge('lucky_ladder');
      if (gk === 'ludo') unlockBadge('ludo_ace');
      if (gk === 'chinesecheckers' && st && st.ruleMode === 'capture') unlockBadge('cc_capture_king');
      if (gk === 'battleship') unlockBadge('admiral_win');
      if (gk === 'guesswho') unlockBadge('detective_win');
      if (gk === 'junqi') unlockBadge('general_win');
      if (gk === 'mastermind') unlockBadge('codebreaker_win');
      if (gk === 'uno') unlockBadge('uno_master');
      if (gk === 'quickdraw') unlockBadge('picasso_artist');
      if (gk === 'minesweeper') unlockBadge('minesweeper_ace');
    }
    writeStats(stats);
  }

  function getPlayerDisplay(slot, sideDefault, isAI, aiLv) {
    const p = profiles[slot] || { name: sideDefault, avatar: '👤' };
    if (FCS.net && FCS.net.isActive() && slot === 'p2') {
      const pi = FCS.net.getPeerInfo();
      return { avatar: pi.avatar || '📡', name: `${pi.name || '聯機對手'}（聯機）`, shortName: pi.name || '聯機對手' };
    }
    if (isAI) {
      const lvLabel = `Lv.${aiLv || 2}`;
      return { avatar: '🤖', name: `電腦 ${lvLabel}（${sideDefault}）`, shortName: `電腦${lvLabel}(${sideDefault})` };
    }
    const customName = (p.name || '').trim();
    const isDefault = !customName || /^玩家[一二三四五六]$/.test(customName);
    return { avatar: p.avatar || '👤', name: isDefault ? sideDefault : `${customName}（${sideDefault}）`, shortName: isDefault ? sideDefault : customName };
  }

  FCS.FONT_STACK = FONT_STACK;
  FCS.SOLO_GAMES = SOLO_GAMES;
  FCS.ALL_GAME_KEYS = ALL_GAME_KEYS;
  FCS.P2P_GAMES = P2P_GAMES;
  FCS.MULTI_DEVICE_GAMES = MULTI_DEVICE_GAMES;
  FCS.FLIP_PERSPECTIVE_GAMES = FLIP_PERSPECTIVE_GAMES;
  FCS.MULTIPLAYER_LIMITS = MULTIPLAYER_LIMITS;
  FCS.MULTIPLAYER_GAMES = MULTIPLAYER_GAMES;
  FCS.GAME_META = GAME_META;
  FCS.LOBBY_TABS = LOBBY_TABS;
  FCS.LOBBY_CATEGORIES = LOBBY_CATEGORIES;
  FCS.toggleFavoriteGame = toggleFavoriteGame;
  FCS.AI_LEVELS = AI_LEVELS;
  FCS.AVATARS = AVATARS;
  FCS.BADGE_DEFS = BADGE_DEFS;
  FCS.GAME_TIPS = GAME_TIPS;

  FCS.currentGame = 'jungle';
  FCS.games = {};
  FCS.boardZoomMode = false;
  FCS.aiThinking = false;
  FCS.aiTimeoutId = null;
  FCS.hintMove = null;
  FCS.replay = { active: false, index: 0, timerId: null, speed: 1, savedLiveState: null };

  FCS.getGameMode = getGameMode;
  FCS.saveGameModes = saveGameModes;
  FCS.getProfiles = () => profiles;
  FCS.saveProfiles = saveProfiles;
  FCS.getPrefs = () => prefs;
  FCS.savePrefs = savePrefs;
  FCS.getUnlockedBadges = () => unlockedBadges;
  FCS.unlockBadge = unlockBadge;
  FCS.trackGameVisited = trackGameVisited;
  FCS.applyTheme = applyTheme;
  FCS.getPlayerDisplay = getPlayerDisplay;

  FCS.getPartyBoard = () => partyBoard;
  FCS.savePartyBoard = savePartyBoard;
  FCS.recordPartyWin = recordPartyWin;
  FCS.resetPartyBoard = resetPartyBoard;

  FCS.preloadAssets = preloadAssets;
  FCS.getAsset = getAsset;
  FCS.getAssetUrl = getAssetUrl;
  FCS.drawCoverImage = drawCoverImage;
  FCS.formatDuration = formatDuration;
  FCS.formatDateNow = formatDateNow;
  FCS.drawRoundedRect = drawRoundedRect;
  FCS.showToast = showToast;
  FCS.snapshotState = snapshotState;
  FCS.initReplay = initReplay;
  FCS.pushReplayFrame = pushReplayFrame;
  FCS.readSaves = readSaves;
  FCS.writeSaves = writeSaves;
  FCS.readStats = readStats;
  FCS.writeStats = writeStats;
  FCS.recordGameResult = recordGameResult;
  FCS.getActiveState = () => FCS.games[FCS.currentGame];
})(window.FCS = window.FCS || {});
