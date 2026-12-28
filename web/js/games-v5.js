/* ============================================================================
 * 親子棋館 v5.0.0 — 4 New Flagship Games Logic, AI & Hints
 * 1. 🏙️ 香港地產小富翁 (Mini HK Monopoly, 2–4P + AI Lv.1–5 + QR P2P)
 * 2. 🖼️ 數織繪圖 (Nonogram / Picross, 5×5 & 10×10, 22 Cute Color-Reveal Puzzles)
 * 3. 💎 孔明棋／獨立鑽石 (Peg Solitaire, 33-Hole English Cross + Hint + Rank)
 * 4. 🃏 親子記憶翻牌對決 (Memory Match, 1P Timed / 2–4P / AI / QR P2P, 4 Themes)
 * ============================================================================ */
(function (FCS) {
  'use strict';

  /* ==================== DETERMINISTIC PRNG ==================== */
  function mulberry32(seed) {
    let a = (Number(seed) >>> 0) || 500001;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function randomSeed() {
    return Math.floor(100000 + Math.random() * 899999);
  }
  function shuffleArr(arr, rng) {
    const a = arr.slice();
    const r = rng || Math.random;
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }

  /* ============================================================================
   * 1. 🏙️ 香港地產小富翁 (MINI HK MONOPOLY — 20 LANDMARK TILES)
   * ============================================================================ */
  // 20 tiles arranged clockwise around a 6×6 perimeter:
  // Top row (r=0): c=0..5 (tiles 0..5)
  // Right col (c=5): r=1..4 (tiles 6..9)
  // Bottom row (r=5): c=5..0 (tiles 10..15)
  // Left col (c=0): r=4..1 (tiles 16..19)
  const HKM_TILES = [
    { idx: 0,  r: 0, c: 0, type: 'start',   name: '起點',     icon: '🏁', color: '#16a34a', desc: '經過或停留領取 HK$2,000 薪金' },
    { idx: 1,  r: 0, c: 1, type: 'prop',    name: '旺角',     icon: '🏮', color: '#e11d48', price: 600,  build: 400, rents: [150, 350, 620, 950],  district: '九龍' },
    { idx: 2,  r: 0, c: 2, type: 'mtr',     name: '港鐵快線', icon: '🚇', color: '#0284c7', warpTo: 14, desc: '乘搭港鐵快線直達港島站！' },
    { idx: 3,  r: 0, c: 3, type: 'prop',    name: '尖沙咀',   icon: '🌃', color: '#e11d48', price: 800,  build: 500, rents: [200, 460, 780, 1200], district: '九龍' },
    { idx: 4,  r: 0, c: 4, type: 'chance',  name: '機會卡',   icon: '🎴', color: '#d97706', desc: '抽取一張香港特色機會卡！' },
    { idx: 5,  r: 0, c: 5, type: 'rest',    name: '休息站',   icon: '☕', color: '#0d9488', bonus: 200, desc: '維港茶座嘆杯奶茶，領 HK$200 津貼！' },
    { idx: 6,  r: 1, c: 5, type: 'prop',    name: '沙田',     icon: '🏇', color: '#059669', price: 700,  build: 450, rents: [170, 400, 700, 1050], district: '新界' },
    { idx: 7,  r: 2, c: 5, type: 'prop',    name: '馬鞍山',   icon: '🌊', color: '#059669', price: 750,  build: 450, rents: [180, 420, 730, 1100], district: '新界' },
    { idx: 8,  r: 3, c: 5, type: 'bonus',   name: '獎學金',   icon: '🎓', color: '#7c3aed', amount: 600, desc: '親子好學獎學金！獲得 HK$600！' },
    { idx: 9,  r: 4, c: 5, type: 'prop',    name: '西貢',     icon: '⛵', color: '#059669', price: 900,  build: 550, rents: [220, 500, 860, 1320], district: '新界' },
    { idx: 10, r: 5, c: 5, type: 'prop',    name: '海洋公園', icon: '🐬', color: '#2563eb', price: 1100, build: 650, rents: [280, 620, 1050, 1600], district: '景點' },
    { idx: 11, r: 5, c: 4, type: 'prop',    name: '銅鑼灣',   icon: '🛍️', color: '#ea580c', price: 1200, build: 700, rents: [300, 680, 1150, 1750], district: '港島' },
    { idx: 12, r: 5, c: 3, type: 'fate',    name: '命運卡',   icon: '🔮', color: '#9333ea', desc: '抽取一張香港命運卡！' },
    { idx: 13, r: 5, c: 2, type: 'prop',    name: '赤柱',     icon: '🏖️', color: '#ea580c', price: 1000, build: 600, rents: [250, 560, 960, 1480], district: '港島' },
    { idx: 14, r: 5, c: 1, type: 'mtr',     name: '港鐵快線', icon: '🚇', color: '#0284c7', warpTo: 2,  desc: '乘搭港鐵過海直達旺角站！' },
    { idx: 15, r: 5, c: 0, type: 'prop',    name: '迪士尼',   icon: '🏰', color: '#2563eb', price: 1400, build: 800, rents: [360, 800, 1350, 2050], district: '景點' },
    { idx: 16, r: 4, c: 0, type: 'prop',    name: '中環',     icon: '🏦', color: '#b91c1c', price: 1600, build: 900, rents: [420, 920, 1550, 2350], district: '港島' },
    { idx: 17, r: 3, c: 0, type: 'tax',     name: '交稅',     icon: '💸', color: '#475569', amount: 500, desc: '繳交物業差餉與利得稅 HK$500' },
    { idx: 18, r: 2, c: 0, type: 'prop',    name: '香港機場', icon: '✈️', color: '#2563eb', price: 1500, build: 850, rents: [390, 860, 1450, 2200], district: '景點' },
    { idx: 19, r: 1, c: 0, type: 'prop',    name: '太平山頂', icon: '⛰️', color: '#b91c1c', price: 1800, build: 1000, rents: [480, 1050, 1780, 2680], district: '港島' }
  ];

  const HKM_CHANCE_CARDS = [
    { text: '中咗六合彩三獎！獲得 HK$1,000！', cash: 1000, voice: '恭喜！中咗六合彩，拎一千蚊！' },
    { text: '坐天星小輪遊維港，獲旅遊局現金賞 HK$500！', cash: 500, voice: '坐天星小輪有獎金五百蚊！' },
    { text: '港鐵早鳥優惠，免費前進 2 格！', move: 2, voice: '港鐵早鳥優惠，前進兩格！' },
    { text: '請全家人食點心飲茶，花費 HK$350', cash: -350, voice: '請屋企人飲茶食點心，使咗三百五十蚊！' },
    { text: '投資科技股派息！獲得 HK$800！', cash: 800, voice: '股票派息，賺咗八百蚊！' },
    { text: '直奔起點領雙糧！前進至起點並領 HK$2,000！', gotoStart: true, voice: '直奔起點，即刻出糧兩千蚊！' }
  ];

  const HKM_FATE_CARDS = [
    { text: '政府派發消費券！獲得 HK$700！', cash: 700, voice: '政府派消費券，收七百蚊！' },
    { text: '八號風球停課放假，喺屋企慳返 HK$400！', cash: 400, voice: '打風放假慳返四百蚊！' },
    { text: '行山執到寶藏！獲得 HK$600！', cash: 600, voice: '行山執到寶，獲得六百蚊！' },
    { text: '屋企裝修維修水電，支出 HK$450', cash: -450, voice: '屋企維修支出四百五十蚊！' },
    { text: '每位對手向你派利是 HK$250！', collectAll: 250, voice: '恭喜發財，每人派二百五十蚊利是畀你！' },
    { text: '去西貢食海鮮大餐，花費 HK$400', cash: -400, voice: '西貢食海鮮使咗四百蚊！' }
  ];

  function createHkMonopolyState(playerCount = 2, ruleMode = 'rounds20') {
    const cnt = Math.max(2, Math.min(4, Number(playerCount) || 2));
    const players = [];
    for (let i = 0; i < cnt; i++) {
      players.push({
        idx: i,
        pos: 0,
        cash: 5000,
        bankrupt: false
      });
    }
    const owners = {};   // tileIdx -> playerIdx
    const houses = {};   // tileIdx -> 0..3
    return {
      playerCount: cnt,
      ruleMode: ruleMode === 'bankrupt' ? 'bankrupt' : 'rounds20',
      maxRounds: 20,
      round: 1,
      turn: 0,
      phase: 'roll', // 'roll' | 'decide'
      diceVal: 0,
      players,
      owners,
      houses,
      pendingTile: null,
      lastEvent: '🏙️ 香港地產小富翁開盤！每人獲發 HK$5,000 啟動資金，按「🎲 擲骰子」出發！',
      lastCardText: '',
      gameOver: false,
      winner: null,
      history: [],
      lastMoveDurationSec: { p1: null, p2: null },
      timerRunning: false,
      turnStartTs: 0
    };
  }

  function hkmCalcNetWorth(st, pIdx) {
    const p = st.players[pIdx];
    if (!p || p.bankrupt) return 0;
    let total = p.cash;
    HKM_TILES.forEach(t => {
      if (t.type === 'prop' && st.owners[t.idx] === pIdx) {
        total += t.price + (st.houses[t.idx] || 0) * t.build;
      }
    });
    return total;
  }

  function hkmNextActiveTurn(st, fromIdx) {
    for (let step = 1; step <= st.playerCount; step++) {
      const cand = (fromIdx + step) % st.playerCount;
      if (!st.players[cand].bankrupt) return cand;
    }
    return fromIdx;
  }

  function hkmCheckEnd(st) {
    const alive = st.players.filter(p => !p.bankrupt);
    if (alive.length <= 1) {
      const w = alive[0] ? alive[0].idx : 0;
      return { over: true, winnerIdx: w, reason: '其他對手全數破產，獨佔香港地產王國！' };
    }
    if (st.ruleMode === 'rounds20' && st.round > st.maxRounds) {
      let bestIdx = alive[0].idx, bestVal = -Infinity, tie = false;
      alive.forEach(p => {
        const nw = hkmCalcNetWorth(st, p.idx);
        if (nw > bestVal) { bestVal = nw; bestIdx = p.idx; tie = false; }
        else if (nw === bestVal) { tie = true; }
      });
      const summary = st.players.map((p, i) => `${FCS.party.PARTY_PLAYERS[i].initial} HK$${hkmCalcNetWorth(st, i).toLocaleString()}`).join(' · ');
      return {
        over: true,
        winnerIdx: tie ? -1 : bestIdx,
        reason: `20 回合限時總資產結算！${summary}`
      };
    }
    return { over: false };
  }

  function hkmResolveLanding(st, pIdx, tileIdx) {
    const p = st.players[pIdx];
    const t = HKM_TILES[tileIdx];
    const pl = FCS.party.PARTY_PLAYERS[pIdx];
    st.pendingTile = null;
    st.lastCardText = '';
    let voice = '';
    let needsDecision = false;

    if (t.type === 'start') {
      st.lastEvent = `🏁 ${pl.name} 停喺起點，領取 HK$2,000！`;
      voice = '返到起點，出糧兩千蚊！';
    } else if (t.type === 'rest') {
      p.cash += t.bonus;
      st.lastEvent = `☕ ${pl.name} 喺維港休息站嘆茶，領 HK$${t.bonus} 津貼！`;
      voice = '休息站嘆奶茶，拎二百蚊津貼！';
    } else if (t.type === 'bonus') {
      p.cash += t.amount;
      st.lastEvent = `🎓 ${pl.name} 獲得親子獎學金 HK$${t.amount}！`;
      voice = '恭喜獲得獎學金六百蚊！';
    } else if (t.type === 'tax') {
      p.cash -= t.amount;
      st.lastEvent = `💸 ${pl.name} 繳交香港物業差餉 HK$${t.amount}`;
      voice = '要交稅五百蚊！';
    } else if (t.type === 'mtr') {
      p.pos = t.warpTo;
      if (t.warpTo < tileIdx) p.cash += 2000;
      const destName = HKM_TILES[t.warpTo].name;
      st.lastEvent = `🚇 ${pl.name} 乘搭港鐵快線瞬間傳送至第 ${t.warpTo} 格（${destName}）！`;
      voice = '嘟嘟！搭港鐵快線過海啦！';
    } else if (t.type === 'chance' || t.type === 'fate') {
      const deck = t.type === 'chance' ? HKM_CHANCE_CARDS : HKM_FATE_CARDS;
      const card = deck[Math.floor(Math.random() * deck.length)];
      st.lastCardText = `${t.icon} ${card.text}`;
      voice = card.voice;
      if (card.cash) p.cash += card.cash;
      if (card.collectAll) {
        st.players.forEach(op => {
          if (op.idx !== pIdx && !op.bankrupt) {
            const pay = Math.min(op.cash, card.collectAll);
            op.cash -= pay;
            p.cash += pay;
          }
        });
      }
      if (card.gotoStart) { p.pos = 0; p.cash += 2000; }
      else if (card.move) {
        p.pos = (p.pos + card.move) % HKM_TILES.length;
      }
      st.lastEvent = `${t.icon} ${pl.name} 抽中：${card.text}`;
    } else if (t.type === 'prop') {
      const owner = st.owners[t.idx];
      if (owner === undefined) {
        if (p.cash >= t.price) {
          st.pendingTile = t.idx;
          needsDecision = true;
          st.lastEvent = `🏙️ ${pl.name} 抵達【${t.name}】！可花 HK$${t.price.toLocaleString()} 購入地皮`;
        } else {
          st.lastEvent = `🏙️ ${pl.name} 經過【${t.name}】（現金不足買地）`;
        }
      } else if (owner === pIdx) {
        const lv = st.houses[t.idx] || 0;
        if (lv < 3 && p.cash >= t.build) {
          st.pendingTile = t.idx;
          needsDecision = true;
          st.lastEvent = `🏗️ ${pl.name} 返到自己地頭【${t.name}】！可花 HK$${t.build} 升級起第 ${lv + 1} 層樓`;
        } else {
          st.lastEvent = `🏡 ${pl.name} 巡視自家地標【${t.name}】（已滿級 3 層樓）`;
        }
      } else {
        const lv = st.houses[t.idx] || 0;
        const rent = t.rents[lv] || t.rents[0];
        const ownerPl = FCS.party.PARTY_PLAYERS[owner];
        const actualPay = Math.min(Math.max(0, p.cash), rent);
        p.cash -= rent;
        if (!st.players[owner].bankrupt) st.players[owner].cash += actualPay;
        st.lastEvent = `💰 ${pl.name} 踩中 ${ownerPl.name} 嘅【${t.name}】(${lv}層樓)，自動交租 HK$${rent.toLocaleString()}！`;
        voice = `哎呀！踩中${t.name}，交租${rent}蚊！`;
      }
    }

    // Check bankruptcy
    if (p.cash < 0) {
      p.bankrupt = true;
      p.cash = 0;
      Object.keys(st.owners).forEach(k => {
        if (st.owners[k] === pIdx) { delete st.owners[k]; delete st.houses[k]; }
      });
      st.lastEvent += ` 💥 ${pl.name} 資金耗盡宣告破產！`;
      voice = `${pl.name}破產啦！`;
      needsDecision = false;
      st.pendingTile = null;
    }

    return { needsDecision, voice };
  }

  function hkmAdvanceTurn(st) {
    const prev = st.turn;
    const next = hkmNextActiveTurn(st, prev);
    if (next <= prev) st.round++;
    st.turn = next;
    st.phase = 'roll';
    st.pendingTile = null;
  }

  function aiChooseHkMonopoly(st, level) {
    if (st.phase === 'roll') {
      return { hkmRoll: true, reason: '擲骰子前進探索香港地標！' };
    }
    const t = HKM_TILES[st.pendingTile];
    if (!t) return { hkmSkip: true, reason: '結束回合' };
    const p = st.players[st.turn];
    const isBuy = st.owners[t.idx] === undefined;
    const cost = isBuy ? t.price : t.build;
    const reserve = level >= 4 ? 700 : (level >= 2 ? 400 : 100);
    if (p.cash - cost >= reserve || (isBuy && t.price >= 1200 && p.cash >= cost)) {
      return { hkmBuy: true, reason: isBuy ? `建議購入【${t.name}】(HK$${cost}) 收租賺錢！` : `建議升級【${t.name}】起樓 (HK$${cost}) 提高租金！` };
    }
    return { hkmSkip: true, reason: '建議保留現金應付租金風險，暫時跳過！' };
  }

  /* ============================================================================
   * 2. 🖼️ 數織繪圖 (NONOGRAM / PICROSS — 22 CURATED COLOR-REVEAL PUZZLES)
   * ============================================================================ */
  // Palette codes: '.' = empty, others map to vivid color hex for victory reveal!
  const NONO_PALETTE = {
    R: '#ef4444', O: '#f97316', Y: '#facc15', G: '#22c55e', D: '#15803d',
    B: '#3b82f6', N: '#1e3a8a', P: '#a855f7', K: '#ec4899', W: '#f8fafc',
    S: '#94a3b8', T: '#b45309', C: '#06b6d4', E: '#1e293b'
  };

  const NONO_PUZZLES_5 = [
    { id: 'n5_heart',   name: '❤️ 紅心',     art: ['.R.R.', 'RRRRR', 'RRRRR', '.RRR.', '..R..'] },
    { id: 'n5_smile',   name: '😊 笑臉',     art: ['.Y.Y.', '.Y.Y.', '.....', 'Y...Y', '.YYY.'] },
    { id: 'n5_star',    name: '⭐ 星星',     art: ['..Y..', '.YYY.', 'YYYYY', '.YYY.', 'Y...Y'] },
    { id: 'n5_crown',   name: '👑 皇冠',     art: ['Y.Y.Y', 'YYYYY', 'YRRYR', 'YYYYY', '.....'] },
    { id: 'n5_boat',    name: '⛵ 小帆船',   art: ['..W..', '..WW.', '..WWW', 'TTTTT', '.TTT.'] },
    { id: 'n5_tree',    name: '🎄 聖誕樹',   art: ['..G..', '.GGG.', 'GGGGG', '.GGG.', '..T..'] },
    { id: 'n5_fish',    name: '🐟 小魚仔',   art: ['.CCC.', 'C.CCC', 'CCCCC', 'C.CCC', '.CCC.'] },
    { id: 'n5_mush',    name: '🍄 紅蘑菇',   art: ['.RRR.', 'RRRRR', 'RRRRR', '..W..', '.WWW.'] },
    { id: 'n5_apple',   name: '🍎 紅蘋果',   art: ['..G..', '.RRR.', 'RRRRR', 'RRRRR', '.RRR.'] },
    { id: 'n5_chick',   name: '🐥 小雞',     art: ['.YY..', 'YYYYO', '.YYY.', 'YYYY.', '.O.O.'] },
    { id: 'n5_rocket',  name: '🚀 小火箭',   art: ['..R..', '.RWR.', '.RRR.', 'RRRRR', 'O.O.O'] },
    { id: 'n5_tram',    name: '🚃 叮叮車',   art: ['.GGG.', 'GWGGW', 'GGGGG', 'GYGYG', '.E.E.'] }
  ];

  const NONO_PUZZLES_10 = [
    {
      id: 'n10_dino', name: '🦕 可愛恐龍',
      art: [
        '.....GGGG.',
        '....GGWGGG',
        '....GGGGGG',
        '....GGG...',
        '...GGGG...',
        '..GGGGG...',
        '.GGGGGG...',
        'GGGGGGG...',
        '..GG.GG...',
        '..GG.GG...'
      ]
    },
    {
      id: 'n10_panda', name: '🐼 香港熊貓',
      art: [
        '.EE....EE.',
        'EEE....EEE',
        '.EWWWWWWE.',
        '.WWEWWWEW.',
        '.WEEWWEEW.',
        '.WWWWWEEW.',
        '..WWEEWW..',
        '.EEWWWWEE.',
        '.EWWWWWWE.',
        '..EE..EE..'
      ]
    },
    {
      id: 'n10_rocket', name: '🚀 太空火箭',
      art: [
        '....RR....',
        '...RRRR...',
        '...RWW R..'.replace(' ', ''),
        '..RRCCRR..',
        '..RRCCRR..',
        '..RRRRRR..',
        '.RRRRRRRR.',
        'RR.RRRR.RR',
        'R..OYYO..R',
        '...O..O...'
      ]
    },
    {
      id: 'n10_tram', name: '🚃 港島叮叮',
      art: [
        '....EE....',
        '..GGGGGG..',
        '.GWWGGWWG.',
        '.GWWGGWWG.',
        '.GGGGGGGG.',
        '.GYYGGYYG.',
        '.GGGGGGGG.',
        '.GGRGGRGG.',
        '..EE..EE..',
        'SSSSSSSSSS'
      ]
    },
    {
      id: 'n10_dimsum', name: '🥟 點心蒸籠',
      art: [
        '..S..S..S.',
        '.S..S..S..',
        '..WWWWWW..',
        '.WWWWWWWW.',
        '.WYYWWYYW.',
        'TTTTTTTTTT',
        'TYYYYYYYYT',
        'TTTTTTTTTT',
        '.TTTTTTTT.',
        '..TTTTTT..'
      ]
    },
    {
      id: 'n10_penguin', name: '🐧 小企鵝',
      art: [
        '...EEEE...',
        '..EEEEEE..',
        '..EWEEWE..',
        '..EEOOEE..',
        '.EEWWWWEE.',
        '.EWWWWWWE.',
        'EEWWWWWWEE',
        '.EWWWWWWE.',
        '..EEWWEE..',
        '..OO..OO..'
      ]
    },
    {
      id: 'n10_castle', name: '🏰 夢幻城堡',
      art: [
        '.R..RR..R.',
        'BBB.BB.BBB',
        'BBBBBBBBBB',
        '.BBBBBBBB.',
        '.BBWBBWBB.',
        '.BBBBBBBB.',
        '.BBBTTBBB.',
        '.BBBTTBBB.',
        'BBBBTTBBBB',
        'GGGGGGGGGG'
      ]
    },
    {
      id: 'n10_sword', name: '⚔️ 勇者寶劍',
      art: [
        '.......CC.',
        '......CCC.',
        '.....CCC..',
        '....CCC...',
        '...CCC....',
        '.Y.CC.....',
        '..YY......',
        '.TTYY.....',
        'TT..Y.....',
        'T.........'
      ]
    },
    {
      id: 'n10_cat', name: '🐱 招財貓',
      art: [
        '.OO....OO.',
        '.OOO..OOO.',
        '.OOOOOOOO.',
        '.OEWOOEWO.',
        '.OOOKKOOO.',
        '..OOOOOO..',
        '.OOWWWWOO.',
        '.OOWWWWOO.',
        '..OOOOOO..',
        '..OO..OO..'
      ]
    },
    {
      id: 'n10_ferry', name: '⛴️ 天星小輪',
      art: [
        '....GG....',
        '..GGGGGG..',
        '.GWWGGWWG.',
        '.GGGGGGGG.',
        'WWWWWWWWWW',
        '.WWWWWWWW.',
        '..GGGGGG..',
        'CCCCCCCCCC',
        '.CC.CC.CC.',
        'CCCCCCCCCC'
      ]
    }
  ];

  function nonoComputeClues(line) {
    const res = [];
    let run = 0;
    for (let i = 0; i < line.length; i++) {
      if (line[i]) run++;
      else if (run > 0) { res.push(run); run = 0; }
    }
    if (run > 0) res.push(run);
    return res.length ? res : [0];
  }

  function nonoLineSatisfied(solLine, userLine) {
    const target = nonoComputeClues(solLine);
    const cur = nonoComputeClues(userLine.map(v => v === 1 ? 1 : 0));
    if (target.length !== cur.length) return false;
    for (let i = 0; i < target.length; i++) if (target[i] !== cur[i]) return false;
    return true;
  }

  function createNonogramState(variant = '5x5', seed = null) {
    const s = seed || randomSeed();
    const is10 = String(variant).startsWith('10');
    const pool = is10 ? NONO_PUZZLES_10 : NONO_PUZZLES_5;
    let idx = 0;
    const mIdx = String(variant).match(/_(\d+)$/);
    if (mIdx) {
      idx = Number(mIdx[1]) % pool.length;
    } else {
      const rng = mulberry32(s);
      idx = Math.floor(rng() * pool.length);
    }
    const puz = pool[idx];
    const size = is10 ? 10 : 5;
    const solution = [];
    const colorMap = [];
    for (let r = 0; r < size; r++) {
      const rowStr = puz.art[r] || '.'.repeat(size);
      const sRow = [], cRow = [];
      for (let c = 0; c < size; c++) {
        const ch = rowStr[c] || '.';
        sRow.push(ch !== '.' ? 1 : 0);
        cRow.push(NONO_PALETTE[ch] || null);
      }
      solution.push(sRow);
      colorMap.push(cRow);
    }
    const rowClues = solution.map(r => nonoComputeClues(r));
    const colClues = [];
    for (let c = 0; c < size; c++) {
      const col = [];
      for (let r = 0; r < size; r++) col.push(solution[r][c]);
      colClues.push(nonoComputeClues(col));
    }
    const grid = Array.from({ length: size }, () => Array(size).fill(0)); // 0=empty, 1=filled, 2=marked X
    return {
      variant: is10 ? `10x10_${idx}` : `5x5_${idx}`,
      size,
      seed: s,
      puzzleId: puz.id,
      puzzleName: puz.name,
      puzzleIdx: idx,
      solution,
      colorMap,
      rowClues,
      colClues,
      grid,
      tool: 'fill', // 'fill' | 'cross'
      mistakes: 0,
      flashWrong: null, // { c, r, ts }
      moves: 0,
      startTs: Date.now(),
      elapsedSec: 0,
      won: false,
      gameOver: false,
      history: [],
      lastEvent: `🖼️ 數織繪圖（${size}×${size}）：根據數字提示填滿方格，解開隱藏圖案！`
    };
  }

  function nonoApplyCell(st, c, r, forceTool = null) {
    if (st.won || r < 0 || r >= st.size || c < 0 || c >= st.size) return { changed: false };
    const tool = forceTool || st.tool;
    const cur = st.grid[r][c];
    const next = tool === 'fill' ? (cur === 1 ? 0 : 1) : (cur === 2 ? 0 : 2);
    if (cur === next) return { changed: false };

    st.history.push(st.grid.map(row => row.slice()));
    if (st.history.length > 80) st.history.shift();
    st.grid[r][c] = next;
    st.moves++;

    let wrong = false;
    if (next === 1 && st.solution[r][c] === 0) {
      st.mistakes++;
      st.flashWrong = { c, r, ts: performance.now() };
      wrong = true;
      if (navigator.vibrate) try { navigator.vibrate(35); } catch (_) {}
    }

    // Check victory (all solution===1 cells filled and no solution===0 cells filled)
    let solved = true;
    for (let rr = 0; rr < st.size && solved; rr++) {
      for (let cc = 0; cc < st.size; cc++) {
        if ((st.solution[rr][cc] === 1) !== (st.grid[rr][cc] === 1)) { solved = false; break; }
      }
    }
    if (solved) {
      st.won = true;
      st.gameOver = true;
      st.elapsedSec = Math.floor((Date.now() - st.startTs) / 1000);
      st.lastEvent = `🎨 揭曉成功！呢幅係【${st.puzzleName}】！（用時 ${FCS.formatDuration(st.elapsedSec)}）`;
      return { changed: true, won: true, wrong: false };
    }
    st.lastEvent = wrong ? '⚠️ 呢格唔應該填色喎，再核對一下行列數字！' : `🖼️ 進行中（已點 ${st.moves} 步）`;
    return { changed: true, won: false, wrong };
  }

  function nonoUndo(st) {
    if (!st.history.length || st.won) return false;
    st.grid = st.history.pop();
    return true;
  }

  function nonoHint(st) {
    if (st.won) return null;
    // First fix any wrongly filled cell
    for (let r = 0; r < st.size; r++) {
      for (let c = 0; c < st.size; c++) {
        if (st.grid[r][c] === 1 && st.solution[r][c] === 0) {
          return { c, r, action: 'clear', reason: `💡 提示：第 ${r + 1} 行第 ${c + 1} 列填多咗，建議清除！` };
        }
      }
    }
    // Otherwise point to an unfilled solution cell
    for (let r = 0; r < st.size; r++) {
      for (let c = 0; c < st.size; c++) {
        if (st.solution[r][c] === 1 && st.grid[r][c] !== 1) {
          return { c, r, action: 'fill', reason: `💡 提示：第 ${r + 1} 行第 ${c + 1} 列應該填色 ⬛！` };
        }
      }
    }
    return null;
  }

  /* ============================================================================
   * 3. 💎 孔明棋／獨立鑽石 (PEG SOLITAIRE — 33-HOLE ENGLISH CROSS)
   * ============================================================================ */
  function pegIsValidHole(r, c) {
    if (r < 0 || r >= 7 || c < 0 || c >= 7) return false;
    if ((r < 2 || r > 4) && (c < 2 || c > 4)) return false;
    return true;
  }

  function createPegSolitaireState(variant = 'english', seed = null) {
    const s = seed || randomSeed();
    const board = Array.from({ length: 7 }, (_, r) =>
      Array.from({ length: 7 }, (_, c) => (pegIsValidHole(r, c) ? 1 : -1))
    );
    if (variant === 'random') {
      const rng = mulberry32(s);
      const holes = [];
      for (let r = 0; r < 7; r++) for (let c = 0; c < 7; c++) if (board[r][c] === 1) holes.push({ r, c });
      const pick = holes[Math.floor(rng() * holes.length)];
      board[pick.r][pick.c] = 0;
    } else {
      board[3][3] = 0;
    }
    return {
      variant: variant === 'random' ? 'random' : 'english',
      seed: s,
      board, // -1=invalid, 0=empty, 1=peg
      selected: null,
      validMoves: [],
      pegsLeft: 32,
      moves: 0,
      startTs: Date.now(),
      elapsedSec: 0,
      won: false,
      gameOver: false,
      rankTitle: '',
      history: [],
      lastMove: null,
      lastEvent: '💎 孔明棋開局！揀一粒寶石隔粒跳過相鄰寶石即可食走，目標剩 1 粒居正中！'
    };
  }

  function pegGetMovesFor(board, r, c) {
    if (!pegIsValidHole(r, c) || board[r][c] !== 1) return [];
    const dirs = [[-2, 0], [2, 0], [0, -2], [0, 2]];
    const res = [];
    for (const [dr, dc] of dirs) {
      const nr = r + dr, nc = c + dc, mr = r + dr / 2, mc = c + dc / 2;
      if (pegIsValidHole(nr, nc) && board[mr][mc] === 1 && board[nr][nc] === 0) {
        res.push({ fromR: r, fromC: c, midR: mr, midC: mc, toR: nr, toC: nc });
      }
    }
    return res;
  }

  function pegGetAllMoves(board) {
    const all = [];
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        if (board[r][c] === 1) all.push(...pegGetMovesFor(board, r, c));
      }
    }
    return all;
  }

  function pegCount(board) {
    let n = 0;
    for (let r = 0; r < 7; r++) for (let c = 0; c < 7; c++) if (board[r][c] === 1) n++;
    return n;
  }

  function pegRateEnd(board) {
    const left = pegCount(board);
    if (left === 1 && board[3][3] === 1) return { won: true, title: '👑 傳奇宗師（獨鑽居中！）' };
    if (left === 1) return { won: true, title: '🏆 鑽石大師（僅餘 1 粒！）' };
    if (left === 2) return { won: false, title: '🥇 智慧高手（餘 2 粒）' };
    if (left === 3) return { won: false, title: '🥈 進階挑戰者（餘 3 粒）' };
    return { won: false, title: `🥉 繼續加油（餘 ${left} 粒）` };
  }

  function pegApplyMove(st, mv) {
    st.history.push(st.board.map(row => row.slice()));
    st.board[mv.fromR][mv.fromC] = 0;
    st.board[mv.midR][mv.midC] = 0;
    st.board[mv.toR][mv.toC] = 1;
    st.moves++;
    st.pegsLeft = pegCount(st.board);
    st.selected = null;
    st.validMoves = [];
    st.lastMove = mv;

    const remMoves = pegGetAllMoves(st.board);
    if (remMoves.length === 0) {
      st.gameOver = true;
      st.elapsedSec = Math.floor((Date.now() - st.startTs) / 1000);
      const rating = pegRateEnd(st.board);
      st.won = rating.won;
      st.rankTitle = rating.title;
      st.lastEvent = `💎 終局評級：${rating.title}（共 ${st.moves} 步 · ${FCS.formatDuration(st.elapsedSec)}）`;
      return { ended: true, won: rating.won, title: rating.title };
    }
    st.lastEvent = `💎 剩餘 ${st.pegsLeft} 粒寶石 · 尚有 ${remMoves.length} 個可跳步法`;
    return { ended: false, won: false };
  }

  function pegUndo(st) {
    if (!st.history.length) return false;
    st.board = st.history.pop();
    st.pegsLeft = pegCount(st.board);
    st.moves = Math.max(0, st.moves - 1);
    st.selected = null;
    st.validMoves = [];
    st.gameOver = false;
    st.won = false;
    st.rankTitle = '';
    st.lastEvent = `↩ 已撤銷，剩餘 ${st.pegsLeft} 粒寶石`;
    return true;
  }

  function pegHint(st) {
    const moves = pegGetAllMoves(st.board);
    if (!moves.length) return null;
    // Heuristic: prefer moves that keep pegs compact around center (3,3) and maximize subsequent mobility
    let best = moves[0], bestScore = -Infinity;
    for (const mv of moves) {
      const b = st.board.map(row => row.slice());
      b[mv.fromR][mv.fromC] = 0; b[mv.midR][mv.midC] = 0; b[mv.toR][mv.toC] = 1;
      const nextMob = pegGetAllMoves(b).length;
      const distCenter = Math.abs(mv.toR - 3) + Math.abs(mv.toC - 3);
      const fromDist = Math.abs(mv.fromR - 3) + Math.abs(mv.fromC - 3);
      const sc = nextMob * 4 + (fromDist - distCenter) * 3 - distCenter;
      if (sc > bestScore) { bestScore = sc; best = mv; }
    }
    return {
      fromC: best.fromC, fromR: best.fromR, toC: best.toC, toR: best.toR,
      reason: `💡 建議將 (${best.fromR + 1},${best.fromC + 1}) 跳至 (${best.toR + 1},${best.toC + 1})，保持棋子向中心聚攏！`
    };
  }

  /* ============================================================================
   * 4. 🃏 親子記憶翻牌對決 (MEMORY MATCH — 4 THEMES × 3 SIZES, 1P–4P + AI + P2P)
   * ============================================================================ */
  const MM_THEMES = {
    animals: {
      label: '🐾 可愛動物',
      bg: '#164e63',
      items: [
        ['🐼', '熊貓'], ['🦁', '獅子'], ['🦊', '狐狸'], ['🐰', '兔仔'],
        ['🐨', '樹熊'], ['🐸', '青蛙'], ['🐧', '企鵝'], ['🦉', '貓頭鷹'],
        ['🐙', '八爪魚'], ['🦋', '蝴蝶'], ['🐢', '烏龜'], ['🦒', '長頸鹿']
      ]
    },
    dimsum: {
      label: '🥟 香港點心',
      bg: '#7c2d12',
      items: [
        ['🥟', '蝦餃'], ['🥠', '燒賣'], ['🥯', '菠蘿油'], ['🥧', '蛋撻'],
        ['🧋', '珍珠奶茶'], ['🍜', '雲吞麵'], ['🧇', '雞蛋仔'], ['🍮', '芒果布甸'],
        ['🍚', '叉燒飯'], ['🫖', '普洱茗茶'], ['🍡', '咖喱魚蛋'], ['🍤', '炸兩春卷']
      ]
    },
    transport: {
      label: '🚇 交通工具',
      bg: '#1e3a8a',
      items: [
        ['🚇', '港鐵'], ['🚃', '叮叮車'], ['🚌', '雙層巴士'], ['🚕', '紅的士'],
        ['⛴️', '天星小輪'], ['🚡', '山頂纜車'], ['✈️', '客機'], ['🚁', '直升機'],
        ['🚄', '高鐵'], ['🚒', '消防車'], ['🚑', '救護車'], ['🚲', '單車']
      ]
    },
    space: {
      label: '🚀 太空探險',
      bg: '#312e81',
      items: [
        ['🚀', '火箭'], ['🛸', '飛碟'], ['🪐', '土星'], ['🌍', '地球'],
        ['🌙', '月球'], ['☀️', '太陽'], ['⭐', '恆星'], ['☄️', '彗星'],
        ['👨‍🚀', '太空人'], ['🛰️', '人造衛星'], ['🌌', '銀河'], ['🔭', '望遠鏡']
      ]
    }
  };

  const MM_SIZES = {
    '4x3': { cols: 4, rows: 3, pairs: 6,  label: '4×3 (12張)' },
    '4x4': { cols: 4, rows: 4, pairs: 8,  label: '4×4 (16張)' },
    '6x4': { cols: 6, rows: 4, pairs: 12, label: '6×4 (24張)' }
  };

  function createMemoryMatchState(playerCount = 2, themeKey = 'animals', sizeKey = '4x4', seed = null) {
    const cnt = Math.max(1, Math.min(4, Number(playerCount) || 2));
    const tKey = MM_THEMES[themeKey] ? themeKey : 'animals';
    const sKey = MM_SIZES[sizeKey] ? sizeKey : '4x4';
    const sz = MM_SIZES[sKey];
    const s = seed || randomSeed();
    const rng = mulberry32(s);
    const chosen = shuffleArr(MM_THEMES[tKey].items, rng).slice(0, sz.pairs);
    const deck = [];
    chosen.forEach(([emoji, name], pairId) => {
      deck.push({ id: pairId * 2,     pairId, emoji, name, faceUp: false, matched: false, matchedBy: -1, flipTs: 0 });
      deck.push({ id: pairId * 2 + 1, pairId, emoji, name, faceUp: false, matched: false, matchedBy: -1, flipTs: 0 });
    });
    const cards = shuffleArr(deck, rng);
    return {
      playerCount: cnt,
      themeKey: tKey,
      sizeKey: sKey,
      cols: sz.cols,
      rows: sz.rows,
      totalPairs: sz.pairs,
      seed: s,
      cards,
      flippedIds: [],
      scores: Array(cnt).fill(0),
      combos: Array(cnt).fill(0),
      turn: 0,
      moves: 0,
      matchedPairs: 0,
      aiMemory: {}, // cardIdx -> pairId (seen cards)
      lockUntil: 0,
      startTs: Date.now(),
      elapsedSec: 0,
      gameOver: false,
      winner: null,
      history: [],
      lastEvent: `🃏 記憶翻牌對決（${MM_THEMES[tKey].label} · ${sz.label}）：翻開兩張相同圖案即得分兼連翻！`,
      lastMoveDurationSec: { p1: null, p2: null },
      timerRunning: false,
      turnStartTs: 0
    };
  }

  function aiChooseMemoryCard(st, level) {
    const hiddenIdxs = [];
    st.cards.forEach((c, idx) => { if (!c.faceUp && !c.matched) hiddenIdxs.push(idx); });
    if (!hiddenIdxs.length) return -1;

    const rememberProb = [0, 0.2, 0.45, 0.68, 0.86, 0.98][Math.max(1, Math.min(5, level || 2))];

    // If 1 card is already flipped, look for its pair in aiMemory
    if (st.flippedIds.length === 1) {
      const firstCard = st.cards[st.flippedIds[0]];
      if (firstCard && Math.random() < rememberProb) {
        const matchIdx = hiddenIdxs.find(idx => st.aiMemory[idx] === firstCard.pairId);
        if (matchIdx !== undefined) return matchIdx;
      }
      return hiddenIdxs[Math.floor(Math.random() * hiddenIdxs.length)];
    }

    // First pick of the turn: check if AI remembers a complete hidden pair!
    if (Math.random() < rememberProb) {
      const byPair = {};
      for (const idx of hiddenIdxs) {
        const pid = st.aiMemory[idx];
        if (pid !== undefined) {
          if (byPair[pid] !== undefined) return byPair[pid];
          byPair[pid] = idx;
        }
      }
    }
    // Prefer unseen cards to gather information
    const unseen = hiddenIdxs.filter(idx => st.aiMemory[idx] === undefined);
    const pool = unseen.length ? unseen : hiddenIdxs;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function hintMemoryMatch(st) {
    const hiddenIdxs = [];
    st.cards.forEach((c, idx) => { if (!c.faceUp && !c.matched) hiddenIdxs.push(idx); });
    if (!hiddenIdxs.length) return null;
    if (st.flippedIds.length === 1) {
      const first = st.cards[st.flippedIds[0]];
      const pairIdx = hiddenIdxs.find(idx => st.cards[idx].pairId === first.pairId);
      if (pairIdx !== undefined) {
        const r = Math.floor(pairIdx / st.cols) + 1, c = (pairIdx % st.cols) + 1;
        return { cardIdx: pairIdx, reason: `💡 提示：配對卡喺第 ${r} 行第 ${c} 列！` };
      }
    }
    // Pick a known pair
    for (let i = 0; i < hiddenIdxs.length; i++) {
      for (let j = i + 1; j < hiddenIdxs.length; j++) {
        if (st.cards[hiddenIdxs[i]].pairId === st.cards[hiddenIdxs[j]].pairId) {
          const r = Math.floor(hiddenIdxs[i] / st.cols) + 1, c = (hiddenIdxs[i] % st.cols) + 1;
          return { cardIdx: hiddenIdxs[i], reason: `💡 建議先翻第 ${r} 行第 ${c} 列呢張卡！` };
        }
      }
    }
    return null;
  }

  FCS.v5 = {
    // HK Monopoly
    HKM_TILES,
    createHkMonopolyState,
    hkmCalcNetWorth,
    hkmCheckEnd,
    hkmResolveLanding,
    hkmAdvanceTurn,
    aiChooseHkMonopoly,
    // Nonogram
    NONO_PUZZLES_5,
    NONO_PUZZLES_10,
    nonoLineSatisfied,
    createNonogramState,
    nonoApplyCell,
    nonoUndo,
    nonoHint,
    // Peg Solitaire
    pegIsValidHole,
    createPegSolitaireState,
    pegGetMovesFor,
    pegGetAllMoves,
    pegApplyMove,
    pegUndo,
    pegHint,
    // Memory Match
    MM_THEMES,
    MM_SIZES,
    createMemoryMatchState,
    aiChooseMemoryCard,
    hintMemoryMatch
  };
})(window.FCS = window.FCS || {});
