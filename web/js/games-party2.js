/* ============================================================================
 * 親子棋館 v3.3.0 — 3 Brand-New Multi-Device Interactive Party Games
 * 1. 🃏 彩虹接龍牌 (Simple Family UNO · 2–5P Multi-Device / AI Lv.1–5 + 💡 Hint)
 * 2. 🎨 你畫我估 (Quick Draw · 125+ Offline HK Traditional Chinese Wordbank)
 * 3. 💣 掃雷大對決 (Minesweeper Versus 9×9 · 2P / AI Lv.1–5 + 💡 Hint)
 * ============================================================================ */
(function (FCS) {
  'use strict';

  /* ==========================================================================
   * 1. 🃏 彩虹接龍牌 (FAMILY UNO · 2–5P)
   * ========================================================================== */
  const UNO_COLORS = [
    { key: 'red',    name: '紅', hex: '#ef4444', dark: '#991b1b', light: '#fca5a5' },
    { key: 'yellow', name: '黃', hex: '#eab308', dark: '#a16207', light: '#fef08a' },
    { key: 'blue',   name: '藍', hex: '#3b82f6', dark: '#1e40af', light: '#93c5fd' },
    { key: 'green',  name: '綠', hex: '#22c55e', dark: '#166534', light: '#86efac' }
  ];
  const UNO_COLOR_MAP = {};
  UNO_COLORS.forEach(c => { UNO_COLOR_MAP[c.key] = c; });

  function unoShuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function unoBuildDeck() {
    const deck = [];
    let cid = 1;
    for (const c of UNO_COLORS) {
      for (let n = 0; n <= 9; n++) {
        deck.push({ id: `u_${cid++}`, color: c.key, kind: 'num', value: String(n), label: String(n) });
        if (n >= 1 && n <= 9) {
          deck.push({ id: `u_${cid++}`, color: c.key, kind: 'num', value: String(n), label: String(n) });
        }
      }
      for (let k = 0; k < 2; k++) {
        deck.push({ id: `u_${cid++}`, color: c.key, kind: 'skip',    value: 'skip',    label: '🚫' });
        deck.push({ id: `u_${cid++}`, color: c.key, kind: 'reverse', value: 'reverse', label: '🔄' });
        deck.push({ id: `u_${cid++}`, color: c.key, kind: 'draw2',   value: 'draw2',   label: '+2' });
      }
    }
    for (let k = 0; k < 4; k++) {
      deck.push({ id: `u_${cid++}`, color: 'wild', kind: 'wild',  value: 'wild',  label: '🌈' });
      deck.push({ id: `u_${cid++}`, color: 'wild', kind: 'wild4', value: 'wild4', label: '+4' });
    }
    return unoShuffle(deck);
  }

  function unoSortHand(hand) {
    const ord = { red: 0, yellow: 1, blue: 2, green: 3, wild: 4 };
    hand.sort((a, b) => (ord[a.color] - ord[b.color]) || a.value.localeCompare(b.value));
    return hand;
  }

  function unoCanPlay(card, topCard, activeColor) {
    if (!card) return false;
    if (card.color === 'wild') return true;
    if (card.color === activeColor) return true;
    if (topCard && card.value === topCard.value) return true;
    return false;
  }

  function createUnoState(playerCount = 3) {
    const pc = Math.max(2, Math.min(5, Number(playerCount) || 3));
    const deck = unoBuildDeck();
    const hands = [];
    for (let i = 0; i < pc; i++) {
      hands.push(unoSortHand(deck.splice(0, 7)));
    }
    // Draw first non-wild starter card
    let starterIdx = deck.findIndex(c => c.kind === 'num');
    if (starterIdx < 0) starterIdx = 0;
    const starter = deck.splice(starterIdx, 1)[0];

    return {
      playerCount: pc,
      deck,
      discard: [starter],
      activeColor: starter.color === 'wild' ? 'red' : starter.color,
      hands,
      handCounts: hands.map(h => h.length),
      turn: 0,
      direction: 1, // 1 = clockwise, -1 = counter-clockwise
      pendingWildCardId: null,
      unoCallout: null, // { seat, ts }
      lastEvent: `開局！請打出【${UNO_COLOR_MAP[starter.color === 'wild' ? 'red' : starter.color].name}色】或數字【${starter.label}】`,
      winner: null,
      gameOver: false,
      history: [],
      timerRunning: false,
      turnStartTs: 0,
      lastMoveDurationSec: { p1: null, p2: null }
    };
  }

  function unoRefillDeckIfNeeded(st) {
    if (st.deck.length > 0 || st.discard.length <= 1) return;
    const top = st.discard.pop();
    st.deck = unoShuffle(st.discard);
    st.discard = [top];
  }

  function unoDrawFromDeck(st, seat, count = 1) {
    const drawn = [];
    for (let i = 0; i < count; i++) {
      unoRefillDeckIfNeeded(st);
      if (st.deck.length === 0) break;
      const c = st.deck.pop();
      st.hands[seat].push(c);
      drawn.push(c);
    }
    unoSortHand(st.hands[seat]);
    st.handCounts = st.hands.map(h => h.length);
    return drawn;
  }

  function unoNextSeat(st, steps = 1) {
    return (st.turn + st.direction * steps + st.playerCount * 10) % st.playerCount;
  }

  function unoBestColorForHand(hand) {
    const counts = { red: 0, yellow: 0, blue: 0, green: 0 };
    for (const c of hand) if (c.color !== 'wild') counts[c.color]++;
    let best = 'red', mx = -1;
    for (const k of Object.keys(counts)) {
      if (counts[k] > mx) { mx = counts[k]; best = k; }
    }
    return best;
  }

  function aiChooseUno(st, seat, level) {
    const hand = st.hands[seat] || [];
    const top = st.discard[st.discard.length - 1];
    const playable = hand.filter(c => unoCanPlay(c, top, st.activeColor));
    if (!playable.length) return { action: 'draw' };
    if (level <= 1) {
      const pick = playable[Math.floor(Math.random() * playable.length)];
      return { action: 'play', card: pick, chosenColor: pick.color === 'wild' ? unoBestColorForHand(hand) : pick.color };
    }
    // Smart scoring: prefer action cards when next player has few cards, save wilds for last!
    const nextSeat = unoNextSeat(st, 1);
    const nextUrgent = (st.handCounts[nextSeat] || 7) <= 2;
    let best = playable[0], bestSc = -1e9;
    for (const c of playable) {
      let sc = 10 + Math.random() * (6 - level) * 3;
      if (c.kind === 'num') sc += Number(c.value) * 0.8 + 8;
      if (c.kind === 'draw2') sc += nextUrgent ? 38 : 16;
      if (c.kind === 'skip') sc += nextUrgent ? 32 : 14;
      if (c.kind === 'reverse') sc += nextUrgent ? 26 : 12;
      if (c.kind === 'wild') sc -= (hand.length > 2 ? 12 : -15);
      if (c.kind === 'wild4') sc += nextUrgent ? 35 : -10;
      if (sc > bestSc) { bestSc = sc; best = c; }
    }
    return { action: 'play', card: best, chosenColor: best.color === 'wild' ? unoBestColorForHand(hand.filter(x => x.id !== best.id)) : best.color };
  }

  function hintUno(st, seat) {
    const ch = aiChooseUno(st, seat, 5);
    if (ch.action === 'draw') return { draw: true, reason: '暫無可出嘅牌，點擊中央牌庫抽 1 張！' };
    const colTxt = ch.card.color === 'wild' ? `🌈萬能牌（建議轉${UNO_COLOR_MAP[ch.chosenColor].name}色）` : `【${UNO_COLOR_MAP[ch.card.color].name} ${ch.card.label}】`;
    return { cardId: ch.card.id, reason: `建議打出 ${colTxt}！` };
  }

  /* ==========================================================================
   * 2. 🎨 你畫我估 (QUICK DRAW — 125+ Offline HK Traditional Chinese Wordbank)
   * ========================================================================== */
  const QD_WORDBANK = [
    // 🐾 動物 (25)
    { w: '大熊貓', cat: '🐾 動物' }, { w: '長頸鹿', cat: '🐾 動物' }, { w: '企鵝', cat: '🐾 動物' },
    { w: '海豚', cat: '🐾 動物' }, { w: '八爪魚', cat: '🐾 動物' }, { w: '袋鼠', cat: '🐾 動物' },
    { w: '獅子', cat: '🐾 動物' }, { w: '大象', cat: '🐾 動物' }, { w: '河馬', cat: '🐾 動物' },
    { w: '斑馬', cat: '🐾 動物' }, { w: '貓頭鷹', cat: '🐾 動物' }, { w: '蝴蝶', cat: '🐾 動物' },
    { w: '恐龍', cat: '🐾 動物' }, { w: '鱷魚', cat: '🐾 動物' }, { w: '樹熊', cat: '🐾 動物' },
    { w: '烏龜', cat: '🐾 動物' }, { w: '小白兔', cat: '🐾 動物' }, { w: '狐狸', cat: '🐾 動物' },
    { w: '蜜蜂', cat: '🐾 動物' }, { w: '螃蟹', cat: '🐾 動物' }, { w: '鯨魚', cat: '🐾 動物' },
    { w: '火烈鳥', cat: '🐾 動物' }, { w: '松鼠', cat: '🐾 動物' }, { w: '刺蝟', cat: '🐾 動物' },
    { w: '鸚鵡', cat: '🐾 動物' },
    // 🍜 港式美食 (25)
    { w: '菠蘿油', cat: '🍜 港式美食' }, { w: '蛋撻', cat: '🍜 港式美食' }, { w: '絲襪奶茶', cat: '🍜 港式美食' },
    { w: '魚蛋', cat: '🍜 港式美食' }, { w: '燒賣', cat: '🍜 港式美食' }, { w: '雞蛋仔', cat: '🍜 港式美食' },
    { w: '叉燒包', cat: '🍜 港式美食' }, { w: '雲吞麵', cat: '🍜 港式美食' }, { w: '格仔餅', cat: '🍜 港式美食' },
    { w: '西多士', cat: '🍜 港式美食' }, { w: '紅豆冰', cat: '🍜 港式美食' }, { w: '腸粉', cat: '🍜 港式美食' },
    { w: '點心', cat: '🍜 港式美食' }, { w: '壽司', cat: '🍜 港式美食' }, { w: '拉麵', cat: '🍜 港式美食' },
    { w: '漢堡包', cat: '🍜 港式美食' }, { w: '薄餅', cat: '🍜 港式美食' }, { w: '雪糕', cat: '🍜 港式美食' },
    { w: '西瓜', cat: '🍜 港式美食' }, { w: '士多啤梨', cat: '🍜 港式美食' }, { w: '生日蛋糕', cat: '🍜 港式美食' },
    { w: '珍珠奶茶', cat: '🍜 港式美食' }, { w: '薯條', cat: '🍜 港式美食' }, { w: '餃子', cat: '🍜 港式美食' },
    { w: '熱狗', cat: '🍜 港式美食' },
    // 🚌 交通工具 (25)
    { w: '雙層巴士', cat: '🚌 交通工具' }, { w: '叮叮電車', cat: '🚌 交通工具' }, { w: '天星小輪', cat: '🚌 交通工具' },
    { w: '港鐵列車', cat: '🚌 交通工具' }, { w: '紅色的士', cat: '🚌 交通工具' }, { w: '飛機', cat: '🚌 交通工具' },
    { w: '火箭', cat: '🚌 交通工具' }, { w: '帆船', cat: '🚌 交通工具' }, { w: '潛水艇', cat: '🚌 交通工具' },
    { w: '單車', cat: '🚌 交通工具' }, { w: '消防車', cat: '🚌 交通工具' }, { w: '警車', cat: '🚌 交通工具' },
    { w: '救護車', cat: '🚌 交通工具' }, { w: '直昇機', cat: '🚌 交通工具' }, { w: '熱氣球', cat: '🚌 交通工具' },
    { w: '雪糕車', cat: '🚌 交通工具' }, { w: '校巴', cat: '🚌 交通工具' }, { w: '電單車', cat: '🚌 交通工具' },
    { w: '貨櫃船', cat: '🚌 交通工具' }, { w: '纜車', cat: '🚌 交通工具' }, { w: '滑板車', cat: '🚌 交通工具' },
    { w: '推土機', cat: '🚌 交通工具' }, { w: '太空船', cat: '🚌 交通工具' }, { w: '獨木舟', cat: '🚌 交通工具' },
    { w: '高鐵', cat: '🚌 交通工具' },
    // 🏠 日常用品 (25)
    { w: '雨傘', cat: '🏠 日常用品' }, { w: '眼鏡', cat: '🏠 日常用品' }, { w: '牙刷', cat: '🏠 日常用品' },
    { w: '鬧鐘', cat: '🏠 日常用品' }, { w: '書包', cat: '🏠 日常用品' }, { w: '剪刀', cat: '🏠 日常用品' },
    { w: '電話', cat: '🏠 日常用品' }, { w: '相機', cat: '🏠 日常用品' }, { w: '結他', cat: '🏠 日常用品' },
    { w: '鋼琴', cat: '🏠 日常用品' }, { w: '足球', cat: '🏠 日常用品' }, { w: '籃球', cat: '🏠 日常用品' },
    { w: '風扇', cat: '🏠 日常用品' }, { w: '檯燈', cat: '🏠 日常用品' }, { w: '水壺', cat: '🏠 日常用品' },
    { w: '枕頭', cat: '🏠 日常用品' }, { w: '鑰匙', cat: '🏠 日常用品' }, { w: '手錶', cat: '🏠 日常用品' },
    { w: '電視機', cat: '🏠 日常用品' }, { w: '電腦', cat: '🏠 日常用品' }, { w: '鉛筆', cat: '🏠 日常用品' },
    { w: '地球儀', cat: '🏠 日常用品' }, { w: '行李箱', cat: '🏠 日常用品' }, { w: '望遠鏡', cat: '🏠 日常用品' },
    { w: '皇冠', cat: '🏠 日常用品' },
    // 🌈 自然景觀 (25)
    { w: '彩虹', cat: '🌈 自然景觀' }, { w: '火山', cat: '🌈 自然景觀' }, { w: '金字塔', cat: '🌈 自然景觀' },
    { w: '瀑布', cat: '🌈 自然景觀' }, { w: '雪人', cat: '🌈 自然景觀' }, { w: '太陽', cat: '🌈 自然景觀' },
    { w: '彎月', cat: '🌈 自然景觀' }, { w: '閃電', cat: '🌈 自然景觀' }, { w: '沙灘', cat: '🌈 自然景觀' },
    { w: '仙人掌', cat: '🌈 自然景觀' }, { w: '聖誕樹', cat: '🌈 自然景觀' }, { w: '燈塔', cat: '🌈 自然景觀' },
    { w: '城堡', cat: '🌈 自然景觀' }, { w: '摩天輪', cat: '🌈 自然景觀' }, { w: '帳篷', cat: '🌈 自然景觀' },
    { w: '櫻花', cat: '🌈 自然景觀' }, { w: '向日葵', cat: '🌈 自然景觀' }, { w: '蘑菇', cat: '🌈 自然景觀' },
    { w: '流星', cat: '🌈 自然景觀' }, { w: '山峰', cat: '🌈 自然景觀' }, { w: '海浪', cat: '🌈 自然景觀' },
    { w: '風車', cat: '🌈 自然景觀' }, { w: '小橋', cat: '🌈 自然景觀' }, { w: '雲朵', cat: '🌈 自然景觀' },
    { w: '營火', cat: '🌈 自然景觀' }
  ];

  // Offline AI Drawable Sketch Library (normalized 0..1 coordinates!)
  const QD_AI_SKETCHES = {
    '太陽': [
      { c: '#f59e0b', s: 6, pts: Array.from({ length: 19 }, (_, i) => [0.5 + 0.17 * Math.cos(i * Math.PI / 9), 0.5 + 0.17 * Math.sin(i * Math.PI / 9)]) },
      ...Array.from({ length: 8 }, (_, i) => {
        const a = (i * Math.PI) / 4;
        return { c: '#ef4444', s: 5, pts: [[0.5 + 0.22 * Math.cos(a), 0.5 + 0.22 * Math.sin(a)], [0.5 + 0.34 * Math.cos(a), 0.5 + 0.34 * Math.sin(a)]] };
      })
    ],
    '彩虹': [
      { c: '#ef4444', s: 10, pts: Array.from({ length: 15 }, (_, i) => [0.18 + i * 0.045, 0.72 - Math.sin((i / 14) * Math.PI) * 0.42]) },
      { c: '#f59e0b', s: 10, pts: Array.from({ length: 15 }, (_, i) => [0.22 + i * 0.04, 0.72 - Math.sin((i / 14) * Math.PI) * 0.34]) },
      { c: '#22c55e', s: 10, pts: Array.from({ length: 15 }, (_, i) => [0.26 + i * 0.034, 0.72 - Math.sin((i / 14) * Math.PI) * 0.26]) },
      { c: '#3b82f6', s: 10, pts: Array.from({ length: 15 }, (_, i) => [0.30 + i * 0.028, 0.72 - Math.sin((i / 14) * Math.PI) * 0.18]) }
    ],
    '雪人': [
      { c: '#0284c7', s: 5, pts: Array.from({ length: 17 }, (_, i) => [0.5 + 0.16 * Math.cos(i * Math.PI / 8), 0.68 + 0.16 * Math.sin(i * Math.PI / 8)]) },
      { c: '#0284c7', s: 5, pts: Array.from({ length: 17 }, (_, i) => [0.5 + 0.11 * Math.cos(i * Math.PI / 8), 0.42 + 0.11 * Math.sin(i * Math.PI / 8)]) },
      { c: '#f97316', s: 6, pts: [[0.5, 0.42], [0.62, 0.44]] },
      { c: '#ef4444', s: 7, pts: [[0.38, 0.52], [0.62, 0.52]] }
    ],
    '雨傘': [
      { c: '#ec4899', s: 7, pts: Array.from({ length: 13 }, (_, i) => [0.2 + i * 0.05, 0.48 - Math.sin((i / 12) * Math.PI) * 0.28]) },
      { c: '#ec4899', s: 5, pts: [[0.2, 0.48], [0.8, 0.48]] },
      { c: '#1e293b', s: 6, pts: [[0.5, 0.48], [0.5, 0.82], [0.43, 0.85], [0.39, 0.8]] }
    ],
    '眼鏡': [
      { c: '#1e293b', s: 6, pts: Array.from({ length: 17 }, (_, i) => [0.32 + 0.13 * Math.cos(i * Math.PI / 8), 0.52 + 0.13 * Math.sin(i * Math.PI / 8)]) },
      { c: '#1e293b', s: 6, pts: Array.from({ length: 17 }, (_, i) => [0.68 + 0.13 * Math.cos(i * Math.PI / 8), 0.52 + 0.13 * Math.sin(i * Math.PI / 8)]) },
      { c: '#1e293b', s: 6, pts: [[0.45, 0.52], [0.55, 0.52]] }
    ],
    '皇冠': [
      { c: '#eab308', s: 7, pts: [[0.22, 0.72], [0.22, 0.36], [0.38, 0.54], [0.5, 0.28], [0.62, 0.54], [0.78, 0.36], [0.78, 0.72], [0.22, 0.72]] }
    ],
    '聖誕樹': [
      { c: '#16a34a', s: 7, pts: [[0.5, 0.16], [0.3, 0.44], [0.7, 0.44], [0.5, 0.16]] },
      { c: '#16a34a', s: 7, pts: [[0.5, 0.34], [0.22, 0.72], [0.78, 0.72], [0.5, 0.34]] },
      { c: '#92400e', s: 10, pts: [[0.5, 0.72], [0.5, 0.88]] }
    ],
    '帆船': [
      { c: '#92400e', s: 7, pts: [[0.22, 0.68], [0.78, 0.68], [0.68, 0.82], [0.32, 0.82], [0.22, 0.68]] },
      { c: '#ef4444', s: 6, pts: [[0.5, 0.68], [0.5, 0.22], [0.74, 0.62], [0.5, 0.62]] },
      { c: '#0284c7', s: 5, pts: [[0.14, 0.86], [0.32, 0.82], [0.5, 0.86], [0.68, 0.82], [0.86, 0.86]] }
    ],
    '火箭': [
      { c: '#3b82f6', s: 6, pts: [[0.5, 0.16], [0.62, 0.38], [0.62, 0.72], [0.38, 0.72], [0.38, 0.38], [0.5, 0.16]] },
      { c: '#ef4444', s: 6, pts: [[0.38, 0.62], [0.26, 0.78], [0.38, 0.72]] },
      { c: '#ef4444', s: 6, pts: [[0.62, 0.62], [0.74, 0.78], [0.62, 0.72]] },
      { c: '#f97316', s: 7, pts: [[0.44, 0.74], [0.5, 0.9], [0.56, 0.74]] }
    ],
    '西瓜': [
      { c: '#16a34a', s: 9, pts: Array.from({ length: 13 }, (_, i) => [0.2 + i * 0.05, 0.45 + Math.sin((i / 12) * Math.PI) * 0.32]) },
      { c: '#ef4444', s: 7, pts: [[0.22, 0.46], [0.78, 0.46]] },
      { c: '#1e293b', s: 6, pts: [[0.4, 0.56], [0.41, 0.58]] },
      { c: '#1e293b', s: 6, pts: [[0.52, 0.6], [0.53, 0.62]] },
      { c: '#1e293b', s: 6, pts: [[0.62, 0.55], [0.63, 0.57]] }
    ],
    '閃電': [
      { c: '#eab308', s: 9, pts: [[0.58, 0.16], [0.34, 0.52], [0.52, 0.52], [0.38, 0.86], [0.68, 0.44], [0.5, 0.44], [0.58, 0.16]] }
    ],
    '金字塔': [
      { c: '#d97706', s: 7, pts: [[0.5, 0.22], [0.18, 0.78], [0.82, 0.78], [0.5, 0.22]] },
      { c: '#b45309', s: 5, pts: [[0.5, 0.22], [0.58, 0.78]] }
    ]
  };

  function qdPickRoundWord(usedWords, preferAiSketch = false) {
    const usedSet = new Set(usedWords || []);
    let pool = QD_WORDBANK.filter(item => !usedSet.has(item.w));
    if (preferAiSketch) {
      const sketchPool = pool.filter(item => Boolean(QD_AI_SKETCHES[item.w]));
      if (sketchPool.length > 0) pool = sketchPool;
    }
    if (!pool.length) pool = QD_WORDBANK;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    // Build 4-choice options (prefer same category for fun challenge!)
    const sameCat = QD_WORDBANK.filter(x => x.w !== picked.w && x.cat === picked.cat);
    const distractors = unoShuffle(sameCat).slice(0, 3).map(x => x.w);
    const choices = unoShuffle([picked.w, ...distractors]);
    return { word: picked.w, category: picked.cat, choices };
  }

  function createQuickDrawState(playerCount = 2, drawerIsAi = false) {
    const pc = Math.max(2, Math.min(5, Number(playerCount) || 2));
    const round = qdPickRoundWord([], drawerIsAi);
    return {
      playerCount: pc,
      totalRounds: Math.min(6, Math.max(3, pc * 2)),
      roundNum: 1,
      turn: 0, // drawer seat index
      drawerIdx: 0,
      word: round.word,
      category: round.category,
      choices: round.choices,
      usedWords: [round.word],
      strokes: [], // [{ color, size, pts: [[nx, ny], ...] }]
      brushColor: '#1e293b',
      brushSize: 5,
      scores: Array(pc).fill(0),
      guessedBy: [], // seat indices who already guessed right this round
      roundStartTs: Date.now(),
      roundDurationSec: 60,
      lastEvent: `第 1 回合！畫家請畫出題目，其他玩家快啲搶答！`,
      winner: null,
      gameOver: false,
      history: [],
      timerRunning: true,
      turnStartTs: Date.now(),
      lastMoveDurationSec: { p1: null, p2: null }
    };
  }

  /* ==========================================================================
   * 3. 💣 掃雷大對決 (MINESWEEPER VERSUS 9×9)
   * ========================================================================== */
  const MS_SIZE = 9;
  const MS_MINES = 13;

  function msNeighbors(c, r) {
    const out = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nc = c + dc, nr = r + dr;
        if (nc >= 0 && nc < MS_SIZE && nr >= 0 && nr < MS_SIZE) out.push({ c: nc, r: nr });
      }
    }
    return out;
  }

  function msPopulateMines(st, safeC, safeR) {
    const cells = [];
    for (let r = 0; r < MS_SIZE; r++) {
      for (let c = 0; c < MS_SIZE; c++) {
        if (Math.abs(c - safeC) <= 1 && Math.abs(r - safeR) <= 1) continue;
        cells.push({ c, r });
      }
    }
    const picked = unoShuffle(cells).slice(0, MS_MINES);
    for (const pt of picked) st.mines[pt.r][pt.c] = true;
    for (let r = 0; r < MS_SIZE; r++) {
      for (let c = 0; c < MS_SIZE; c++) {
        if (st.mines[r][c]) { st.adj[r][c] = -1; continue; }
        st.adj[r][c] = msNeighbors(c, r).filter(n => st.mines[n.r][n.c]).length;
      }
    }
    st.minesPlaced = true;
  }

  function createMinesweeperState() {
    return {
      size: MS_SIZE,
      totalMines: MS_MINES,
      minesPlaced: false,
      mines: Array.from({ length: MS_SIZE }, () => Array(MS_SIZE).fill(false)),
      adj: Array.from({ length: MS_SIZE }, () => Array(MS_SIZE).fill(0)),
      revealed: Array.from({ length: MS_SIZE }, () => Array(MS_SIZE).fill(false)),
      owner: Array.from({ length: MS_SIZE }, () => Array(MS_SIZE).fill(null)), // 'p1' | 'p2'
      flagged: Array.from({ length: MS_SIZE }, () => Array(MS_SIZE).fill(false)),
      flagMode: false,
      scores: { p1: 0, p2: 0 },
      minesHit: { p1: 0, p2: 0 },
      safeLeft: MS_SIZE * MS_SIZE - MS_MINES,
      turn: 'p1',
      lastMove: null,
      lastEvent: '點擊任何方格掘出安全藏寶格（+1分），小心避開 13 粒地雷！',
      winner: null,
      gameOver: false,
      history: [],
      timerRunning: false,
      turnStartTs: 0,
      lastMoveDurationSec: { p1: null, p2: null }
    };
  }

  function msDigCell(st, c, r, slot) {
    if (st.gameOver || st.revealed[r][c] || st.flagged[r][c]) return { valid: false };
    if (!st.minesPlaced) msPopulateMines(st, c, r);
    st.lastMove = { c, r };

    if (st.mines[r][c]) {
      st.revealed[r][c] = true;
      st.owner[r][c] = slot;
      st.minesHit[slot]++;
      st.scores[slot] = Math.max(0, st.scores[slot] - 3);
      return { valid: true, hitMine: true, revealedCount: 1 };
    }

    // Flood fill safe zero pockets
    const queue = [{ c, r }];
    const visited = new Set([`${c},${r}`]);
    let count = 0;
    while (queue.length > 0) {
      const cur = queue.shift();
      if (st.revealed[cur.r][cur.c]) continue;
      st.revealed[cur.r][cur.c] = true;
      st.flagged[cur.r][cur.c] = false;
      st.owner[cur.r][cur.c] = slot;
      st.safeLeft--;
      count++;
      if (st.adj[cur.r][cur.c] === 0) {
        for (const nb of msNeighbors(cur.c, cur.r)) {
          const k = `${nb.c},${nb.r}`;
          if (!visited.has(k) && !st.revealed[nb.r][nb.c] && !st.mines[nb.r][nb.c]) {
            visited.add(k);
            queue.push(nb);
          }
        }
      }
    }
    st.scores[slot] += count;
    return { valid: true, hitMine: false, revealedCount: count };
  }

  function msAnalyzeClues(st) {
    // Pure deductive frontier analysis (never peeks at unrevealed st.mines!)
    const definiteMines = new Set();
    const definiteSafe = new Set();
    for (let r = 0; r < MS_SIZE; r++) {
      for (let c = 0; c < MS_SIZE; c++) {
        if (!st.revealed[r][c] || st.adj[r][c] <= 0) continue;
        const nbs = msNeighbors(c, r);
        const exploded = nbs.filter(n => st.revealed[n.r][n.c] && st.mines[n.r][n.c]).length;
        const hidden = nbs.filter(n => !st.revealed[n.r][n.c]);
        const need = st.adj[r][c] - exploded;
        if (hidden.length > 0 && need === hidden.length) {
          hidden.forEach(h => definiteMines.add(`${h.c},${h.r}`));
        } else if (need <= 0 && hidden.length > 0) {
          hidden.forEach(h => definiteSafe.add(`${h.c},${h.r}`));
        }
      }
    }
    // Second pass using definiteMines
    for (let r = 0; r < MS_SIZE; r++) {
      for (let c = 0; c < MS_SIZE; c++) {
        if (!st.revealed[r][c] || st.adj[r][c] <= 0) continue;
        const nbs = msNeighbors(c, r);
        const knownM = nbs.filter(n => (st.revealed[n.r][n.c] && st.mines[n.r][n.c]) || definiteMines.has(`${n.c},${n.r}`)).length;
        const hiddenOther = nbs.filter(n => !st.revealed[n.r][n.c] && !definiteMines.has(`${n.c},${n.r}`));
        if (knownM === st.adj[r][c] && hiddenOther.length > 0) {
          hiddenOther.forEach(h => definiteSafe.add(`${h.c},${h.r}`));
        }
      }
    }
    return { definiteMines, definiteSafe };
  }

  function aiChooseMinesweeper(st, level) {
    const hidden = [];
    for (let r = 0; r < MS_SIZE; r++) {
      for (let c = 0; c < MS_SIZE; c++) {
        if (!st.revealed[r][c] && !st.flagged[r][c]) hidden.push({ c, r });
      }
    }
    if (!hidden.length) return null;
    if (!st.minesPlaced) return { c: 4, r: 4 };
    if (level <= 1) return hidden[Math.floor(Math.random() * hidden.length)];

    const { definiteMines, definiteSafe } = msAnalyzeClues(st);
    const safeList = hidden.filter(p => definiteSafe.has(`${p.c},${p.r}`));
    if (safeList.length > 0 && (level >= 3 || Math.random() < 0.7)) {
      return safeList[Math.floor(Math.random() * safeList.length)];
    }

    // Score remaining hidden cells by lowest estimated mine risk
    const notDefMine = hidden.filter(p => !definiteMines.has(`${p.c},${p.r}`));
    const pool = notDefMine.length ? notDefMine : hidden;
    if (level <= 2) return pool[Math.floor(Math.random() * pool.length)];

    let best = pool[0], bestRisk = 999;
    for (const pt of pool) {
      let risk = 0.16;
      const revNbs = msNeighbors(pt.c, pt.r).filter(n => st.revealed[n.r][n.c] && st.adj[n.r][n.c] > 0);
      for (const rn of revNbs) {
        const rnNbs = msNeighbors(rn.c, rn.r);
        const exploded = rnNbs.filter(x => st.revealed[x.r][x.c] && st.mines[x.r][x.c]).length;
        const hidCnt = rnNbs.filter(x => !st.revealed[x.r][x.c]).length || 1;
        risk = Math.max(risk, (st.adj[rn.r][rn.c] - exploded) / hidCnt);
      }
      const jitter = Math.random() * (6 - level) * 0.04;
      if (risk + jitter < bestRisk) { bestRisk = risk + jitter; best = pt; }
    }
    return best;
  }

  function hintMinesweeper(st) {
    const pt = aiChooseMinesweeper(st, 5);
    if (!pt) return null;
    return { c: pt.c, r: pt.r, fromC: pt.c, fromR: pt.r, toC: pt.c, toR: pt.r, reason: `邏輯推算第 ${pt.r + 1} 排第 ${pt.c + 1} 格最安全！` };
  }

  FCS.party2 = {
    // UNO
    UNO_COLORS,
    UNO_COLOR_MAP,
    unoCanPlay,
    unoSortHand,
    unoDrawFromDeck,
    unoNextSeat,
    unoBestColorForHand,
    createUnoState,
    aiChooseUno,
    hintUno,
    // Quick Draw
    QD_WORDBANK,
    QD_AI_SKETCHES,
    qdPickRoundWord,
    createQuickDrawState,
    // Minesweeper
    MS_SIZE,
    MS_MINES,
    createMinesweeperState,
    msDigCell,
    aiChooseMinesweeper,
    hintMinesweeper
  };
})(window.FCS = window.FCS || {});
