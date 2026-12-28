/* ============================================================================
 * 親子棋館 v3.1.0 — Offline Procedural Multi-Track BGM, Rich SFX & Cantonese Voice
 * Zero external assets, iOS Safari & Android WebView unlock, auto background pause
 * ============================================================================ */
(function (FCS) {
  'use strict';

  const AUDIO_PREF_KEY = 'family_chess_suite_audio_v3';

  const GAME_BGM_STYLE = {
    xiangqi: 'guofeng',
    banqi: 'guofeng',
    go: 'guofeng',
    gomoku: 'guofeng',
    lostcities: 'adventure',
    chess: 'adventure',
    checkers: 'adventure',
    jungle: 'family',
    othello: 'family',
    connect4: 'family',
    dotsboxes: 'family',
    chinesecheckers: 'family',
    gobblet: 'family',
    snakesladders: 'family',
    ludo: 'family',
    battleship: 'adventure',
    guesswho: 'family',
    junqi: 'guofeng',
    mastermind: 'adventure',
    uno: 'family',
    quickdraw: 'family',
    minesweeper: 'adventure',
    hkmonopoly: 'family',
    nonogram: 'guofeng',
    pegsolitaire: 'guofeng',
    memorymatch: 'family'
  };

  const N = {
    C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.00, A3: 220.00, Bb3: 233.08, B3: 246.94,
    C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, Fs4: 369.99, G4: 392.00, A4: 440.00, Bb4: 466.16, B4: 493.88,
    C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, Fs5: 739.99, G5: 783.99, A5: 880.00, B5: 987.77
  };

  const SCORES = {
    guofeng: {
      tempoMs: 520,
      lead: [N.D5, 0, N.E5, N.Fs5, N.A5, 0, N.Fs5, N.E5, N.D5, 0, N.B4, N.A4, N.Fs4, 0, N.A4, 0,
             N.B4, 0, N.D5, N.E5, N.Fs5, 0, N.E5, N.D5, N.B4, N.A4, N.Fs4, N.E4, N.D4, 0, 0, 0],
      pluck: [N.D4, N.A4, N.Fs4, N.A4, N.D4, N.A4, N.B4, N.A4, N.G3, N.D4, N.B4, N.D4, N.A3, N.E4, N.A4, N.E4,
              N.B3, N.Fs4, N.D5, N.Fs4, N.G3, N.D4, N.B4, N.D4, N.A3, N.E4, N.A4, N.Fs4, N.D4, N.A3, N.D4, 0],
      pad: [N.D3, 0, 0, 0, 0, 0, 0, 0, N.G3, 0, 0, 0, N.A3, 0, 0, 0,
            N.B3, 0, 0, 0, N.G3, 0, 0, 0, N.A3, 0, 0, 0, N.D3, 0, 0, 0]
    },
    adventure: {
      tempoMs: 430,
      lead: [N.D5, 0, N.F5, N.E5, N.C5, 0, N.A4, 0, N.Bb4, 0, N.C5, N.D5, N.A4, 0, 0, 0,
             N.F5, 0, N.E5, N.D5, N.C5, N.D5, N.E5, 0, N.D5, 0, N.A4, N.G4, N.A4, 0, 0, 0],
      pluck: [N.D4, N.A4, N.F4, N.A4, N.C4, N.G4, N.E4, N.G4, N.Bb3, N.F4, N.D4, N.F4, N.A3, N.E4, N.C4, N.E4,
              N.F3, N.C4, N.A4, N.C4, N.C4, N.G4, N.E4, N.G4, N.G3, N.D4, N.Bb4, N.D4, N.A3, N.E4, N.A4, N.E4],
      pad: [N.D3, 0, 0, 0, N.C3, 0, 0, 0, N.Bb3, 0, 0, 0, N.A3, 0, 0, 0,
            N.F3, 0, 0, 0, N.C3, 0, 0, 0, N.G3, 0, 0, 0, N.A3, 0, 0, 0],
      drum: [1, 0, 0, 2, 0, 0, 1, 0, 1, 0, 0, 2, 0, 2, 0, 0,
             1, 0, 0, 2, 0, 0, 1, 0, 1, 0, 2, 0, 1, 0, 0, 0]
    },
    family: {
      tempoMs: 390,
      lead: [N.C5, 0, N.E5, N.G5, N.E5, 0, N.D5, N.C5, N.A4, 0, N.C5, N.D5, N.E5, 0, 0, 0,
             N.G5, 0, N.E5, N.D5, N.C5, 0, N.D5, N.E5, N.D5, 0, N.B4, N.G4, N.C5, 0, 0, 0],
      pluck: [N.C4, N.G4, N.E4, N.G4, N.A3, N.E4, N.C4, N.E4, N.F3, N.C4, N.A4, N.C4, N.G3, N.D4, N.B4, N.D4,
              N.C4, N.G4, N.E4, N.G4, N.F3, N.C4, N.A4, N.C4, N.G3, N.D4, N.B4, N.G4, N.C4, N.E4, N.G4, 0],
      pad: [N.C3, 0, 0, 0, N.A3, 0, 0, 0, N.F3, 0, 0, 0, N.G3, 0, 0, 0,
            N.C3, 0, 0, 0, N.F3, 0, 0, 0, N.G3, 0, 0, 0, N.C3, 0, 0, 0]
    }
  };

  let prefs = (function loadAudioPrefs() {
    try {
      const raw = localStorage.getItem(AUDIO_PREF_KEY);
      if (raw) return Object.assign({ musicEnabled: true, sfxEnabled: true, musicVol: 0.38, sfxVol: 0.72 }, JSON.parse(raw));
    } catch (_) {}
    return { musicEnabled: true, sfxEnabled: true, musicVol: 0.38, sfxVol: 0.72 };
  })();

  function saveAudioPrefs() {
    try { localStorage.setItem(AUDIO_PREF_KEY, JSON.stringify(prefs)); } catch (_) {}
  }

  let ctx = null, unlocked = false;
  let bgmMaster = null, bgmFilter = null, bgmDelay = null, bgmDelayFeedback = null, sfxMaster = null;
  let currentStyle = 'family', bgmStep = 0, bgmTimer = null, isAppPaused = false;

  function initNodes() {
    if (ctx) return true;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      ctx = new AudioCtx();
      bgmMaster = ctx.createGain();
      bgmMaster.gain.value = prefs.musicEnabled ? prefs.musicVol : 0;
      bgmFilter = ctx.createBiquadFilter();
      bgmFilter.type = 'lowpass'; bgmFilter.frequency.value = 2800; bgmFilter.Q.value = 0.7;
      bgmDelay = ctx.createDelay(1.0); bgmDelay.delayTime.value = 0.27;
      bgmDelayFeedback = ctx.createGain(); bgmDelayFeedback.gain.value = 0.22;
      bgmFilter.connect(bgmMaster);
      bgmFilter.connect(bgmDelay);
      bgmDelay.connect(bgmDelayFeedback);
      bgmDelayFeedback.connect(bgmDelay);
      bgmDelay.connect(bgmMaster);
      bgmMaster.connect(ctx.destination);

      sfxMaster = ctx.createGain();
      sfxMaster.gain.value = prefs.sfxEnabled ? prefs.sfxVol : 0;
      sfxMaster.connect(ctx.destination);
      return true;
    } catch (_) { return false; }
  }

  function unlock() {
    if (!initNodes()) return false;
    try {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      if (!unlocked) {
        const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource();
        s.buffer = b; s.connect(ctx.destination); s.start(0); unlocked = true;
      }
      if (prefs.musicEnabled && !isAppPaused && !bgmTimer) startBgmLoop();
      return true;
    } catch (_) { return false; }
  }

  function syncVolumes() {
    if (!ctx) return;
    const now = ctx.currentTime;
    if (bgmMaster) {
      const target = (prefs.musicEnabled && !isAppPaused) ? prefs.musicVol : 0.0001;
      bgmMaster.gain.cancelScheduledValues(now);
      bgmMaster.gain.setTargetAtTime(target, now, 0.08);
    }
    if (sfxMaster) {
      const target = (prefs.sfxEnabled && !isAppPaused) ? prefs.sfxVol : 0.0001;
      sfxMaster.gain.cancelScheduledValues(now);
      sfxMaster.gain.setTargetAtTime(target, now, 0.03);
    }
  }

  function playBgmNote(freq, type, dur, vol, detune = 0) {
    if (!ctx || !bgmFilter || !freq || isAppPaused || !prefs.musicEnabled) return;
    try {
      const now = ctx.currentTime, osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = type; osc.frequency.setValueAtTime(freq, now);
      if (detune) osc.detune.setValueAtTime(detune, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(vol, now + (type === 'sine' ? 0.045 : 0.015));
      g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      osc.connect(g).connect(bgmFilter); osc.start(now); osc.stop(now + dur + 0.04);
    } catch (_) {}
  }

  function playSoftDrum(kind) {
    if (!ctx || !bgmFilter || isAppPaused || !prefs.musicEnabled) return;
    try {
      const now = ctx.currentTime, osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = 'sine';
      if (kind === 1) { osc.frequency.setValueAtTime(112, now); osc.frequency.exponentialRampToValueAtTime(52, now + 0.14); g.gain.setValueAtTime(0.11, now); }
      else { osc.frequency.setValueAtTime(210, now); osc.frequency.exponentialRampToValueAtTime(120, now + 0.08); g.gain.setValueAtTime(0.06, now); }
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(g).connect(bgmFilter); osc.start(now); osc.stop(now + 0.18);
    } catch (_) {}
  }

  function tickBgm() {
    if (!ctx || isAppPaused || !prefs.musicEnabled || ctx.state !== 'running') return;
    const sc = SCORES[currentStyle] || SCORES.family;
    const idx = bgmStep % sc.lead.length;
    const leadF = sc.lead[idx], pluckF = sc.pluck[idx], padF = sc.pad[idx], drumK = sc.drum ? sc.drum[idx] : 0;
    if (currentStyle === 'guofeng') {
      if (leadF) { playBgmNote(leadF, 'sine', 0.92, 0.12); playBgmNote(leadF * 2, 'sine', 0.55, 0.022); }
      if (pluckF) playBgmNote(pluckF, 'triangle', 0.58, 0.085);
      if (padF) playBgmNote(padF, 'sine', 2.4, 0.07);
    } else if (currentStyle === 'adventure') {
      if (leadF) { playBgmNote(leadF, 'triangle', 0.78, 0.095); playBgmNote(leadF, 'sine', 0.95, 0.07, 4); }
      if (pluckF) playBgmNote(pluckF, 'triangle', 0.42, 0.075);
      if (padF) { playBgmNote(padF, 'sine', 1.9, 0.085); playBgmNote(padF * 1.5, 'sine', 1.9, 0.045); }
      if (drumK) playSoftDrum(drumK);
    } else {
      if (leadF) playBgmNote(leadF, 'sine', 0.36, 0.13);
      if (pluckF) playBgmNote(pluckF, 'triangle', 0.32, 0.075);
      if (padF) { playBgmNote(padF, 'sine', 1.45, 0.075); playBgmNote(padF * 1.25, 'sine', 1.45, 0.04); }
    }
    bgmStep++;
  }

  function startBgmLoop() {
    stopBgmLoop();
    if (!prefs.musicEnabled || isAppPaused) return;
    const sc = SCORES[currentStyle] || SCORES.family;
    bgmTimer = setInterval(tickBgm, sc.tempoMs);
    syncVolumes();
  }
  function stopBgmLoop() { if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; } }

  function setGameTheme(gameKey) {
    const nextStyle = GAME_BGM_STYLE[gameKey] || 'family';
    if (nextStyle !== currentStyle) { currentStyle = nextStyle; bgmStep = 0; if (bgmTimer) startBgmLoop(); }
  }
  function setMusicEnabled(on) {
    prefs.musicEnabled = Boolean(on); saveAudioPrefs();
    if (prefs.musicEnabled) { unlock(); startBgmLoop(); } else { stopBgmLoop(); syncVolumes(); }
  }
  function setSfxEnabled(on) { prefs.sfxEnabled = Boolean(on); saveAudioPrefs(); syncVolumes(); }
  function setMusicVolume(v) { prefs.musicVol = Math.max(0, Math.min(1, Number(v))); saveAudioPrefs(); syncVolumes(); }
  function setSfxVolume(v) { prefs.sfxVol = Math.max(0, Math.min(1, Number(v))); saveAudioPrefs(); syncVolumes(); }

  function onAppPause() {
    isAppPaused = true; stopBgmLoop();
    if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (_) {}
  }
  function onAppResume() {
    isAppPaused = false;
    if (ctx && ctx.state === 'suspended' && (prefs.musicEnabled || prefs.sfxEnabled)) ctx.resume().catch(() => {});
    if (prefs.musicEnabled && unlocked && !bgmTimer) startBgmLoop();
    syncVolumes();
  }

  function playSfx(type) {
    if (!prefs.sfxEnabled || isAppPaused) return;
    if (!unlock() || !ctx || !sfxMaster) return;
    try {
      const now = ctx.currentTime;
      const tone = (tp, f1, f2, dur, vol, delay = 0) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = tp; o.frequency.setValueAtTime(f1, now + delay);
        if (f2 !== f1) o.frequency.exponentialRampToValueAtTime(f2, now + delay + dur);
        g.gain.setValueAtTime(vol, now + delay);
        g.gain.exponentialRampToValueAtTime(0.001, now + delay + dur + 0.02);
        o.connect(g).connect(sfxMaster); o.start(now + delay); o.stop(now + delay + dur + 0.03);
      };
      const noise = (dur, freq1, freq2, vol, q = 1.4, delay = 0) => {
        const sz = Math.max(128, Math.floor(ctx.sampleRate * dur));
        const buf = ctx.createBuffer(1, sz, ctx.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < sz; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sz * 0.34));
        const n = ctx.createBufferSource(); n.buffer = buf;
        const f = ctx.createBiquadFilter(); f.type = 'bandpass';
        f.frequency.setValueAtTime(freq1, now + delay);
        if (freq2 !== freq1) f.frequency.exponentialRampToValueAtTime(freq2, now + delay + dur);
        f.Q.value = q;
        const g = ctx.createGain(); g.gain.setValueAtTime(vol, now + delay); g.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
        n.connect(f).connect(g).connect(sfxMaster); n.start(now + delay); n.stop(now + delay + dur + 0.02);
      };

      if (type === 'select') tone('sine', 540, 760, 0.06, 0.14);
      else if (type === 'walk') { tone('triangle', 240, 120, 0.08, 0.26); noise(0.05, 800, 320, 0.09); }
      else if (type === 'stone') { tone('triangle', 540, 210, 0.055, 0.28); noise(0.04, 1800, 900, 0.14, 2.2); }
      else if (type === 'stomp') { tone('sine', 135, 36, 0.26, 0.44); noise(0.18, 280, 90, 0.2, 0.9); }
      else if (type === 'jump') { tone('sine', 220, 660, 0.17, 0.19); tone('sine', 660, 185, 0.2, 0.15, 0.16); }
      else if (type === 'fly') { tone('sine', 330, 880, 0.28, 0.2); tone('triangle', 440, 1046, 0.24, 0.14, 0.06); }
      else if (type === 'crash') { noise(0.22, 620, 140, 0.32, 0.8); tone('sawtooth', 320, 80, 0.22, 0.18); }
      else if (type === 'slash') { tone('sawtooth', 560, 140, 0.16, 0.14); noise(0.14, 2200, 600, 0.16); }
      else if (type === 'flip' || type === 'card') { noise(0.09, 1900, 700, 0.16, 1.2); tone('triangle', 360, 640, 0.08, 0.14); }
      else if (type === 'capture') { [330, 440, 659.25].forEach((f, i) => tone('triangle', f, f * 1.02, 0.13, 0.2, i * 0.045)); }
      else if (type === 'combo') { [440, 554.37, 659.25, 880].forEach((f, i) => tone('sine', f, f * 1.03, 0.15, 0.22, i * 0.04)); }
      else if (type === 'gobble') { tone('sine', 260, 520, 0.11, 0.22); tone('triangle', 190, 95, 0.14, 0.26, 0.08); }
      else if (type === 'check' || type === 'trap') { tone('sawtooth', 440, 240, 0.22, 0.15); tone('triangle', 310, 190, 0.2, 0.15, 0.08); }
      else if (type === 'win') { [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone('triangle', f, f, 0.34, 0.22, i * 0.095)); }
      else if (type === 'badge') { [587.33, 739.99, 880, 1174.66].forEach((f, i) => tone('sine', f, f, 0.26, 0.2, i * 0.075)); }
      else if (type === 'splash') { noise(0.24, 980, 320, 0.34, 1.4); }
      else if (type === 'dice') {
        for (let i = 0; i < 4; i++) {
          tone('triangle', 320 + Math.random() * 240, 180, 0.045, 0.16, i * 0.065);
          noise(0.04, 1500, 800, 0.12, 1.8, i * 0.065);
        }
      } else if (type === 'ladder') { [392, 440, 523.25, 587.33, 659.25, 783.99].forEach((f, i) => tone('sine', f, f, 0.14, 0.18, i * 0.055)); }
      else if (type === 'snake') { tone('sine', 640, 150, 0.42, 0.2); tone('triangle', 480, 110, 0.38, 0.12, 0.05); }
      else if (type === 'explosion') {
        tone('sine', 120, 28, 0.42, 0.48);
        noise(0.38, 420, 75, 0.38, 0.75);
        tone('sawtooth', 190, 48, 0.25, 0.16, 0.03);
      } else if (type === 'sonar') {
        tone('sine', 1180, 1170, 0.28, 0.16);
        tone('sine', 1180, 1160, 0.22, 0.08, 0.18);
      } else if (type === 'crack') {
        [440, 554.37, 659.25, 880, 1108.73].forEach((f, i) => tone('triangle', f, f, 0.24, 0.22, i * 0.07));
      } else if (type === 'tick') {
        tone('sine', 960, 880, 0.06, 0.14);
      } else if (type === 'sticker') {
        tone('sine', 587.33, 880, 0.09, 0.18);
        tone('triangle', 880, 1174.66, 0.11, 0.16, 0.06);
      }
    } catch (_) {}
  }

  // ==================== 🎙️ CANTONESE VOICE ANNOUNCER (Native Offline speechSynthesis) ====================
  let cachedCantoneseVoice = null;
  let lastSpeakTs = 0;

  function findCantoneseVoice() {
    try {
      if (!window.speechSynthesis || !window.speechSynthesis.getVoices) return null;
      const voices = window.speechSynthesis.getVoices() || [];
      if (voices.length === 0) return null;
      return voices.find(v => /zh[-_]HK/i.test(v.lang))
        || voices.find(v => /yue/i.test(v.lang))
        || voices.find(v => /cantonese|hong kong|粵|廣東/i.test(v.name || ''))
        || voices.find(v => /^zh/i.test(v.lang))
        || null;
    } catch (_) { return null; }
  }

  try {
    if (window.speechSynthesis && 'onvoiceschanged' in window.speechSynthesis) {
      window.speechSynthesis.onvoiceschanged = () => { cachedCantoneseVoice = findCantoneseVoice(); };
    }
  } catch (_) {}

  function speakCantonese(text, priority = false) {
    try {
      const appPrefs = FCS.getPrefs ? FCS.getPrefs() : {};
      if (!appPrefs.voiceEnabled || isAppPaused || !text) return;
      if (typeof window.speechSynthesis === 'undefined' || typeof window.SpeechSynthesisUtterance === 'undefined') return;
      const now = Date.now();
      if (!priority && now - lastSpeakTs < 1100) return;
      lastSpeakTs = now;
      if (priority) window.speechSynthesis.cancel();
      const utt = new window.SpeechSynthesisUtterance(String(text));
      utt.lang = 'zh-HK';
      if (!cachedCantoneseVoice) cachedCantoneseVoice = findCantoneseVoice();
      if (cachedCantoneseVoice) utt.voice = cachedCantoneseVoice;
      utt.rate = 1.06;
      utt.pitch = 1.04;
      utt.volume = Math.max(0.25, Math.min(1, prefs.sfxVol));
      window.speechSynthesis.speak(utt);
    } catch (_) {
      // Silently ignore if WebView or browser lacks speech synthesis support
    }
  }

  document.addEventListener('visibilitychange', () => { if (document.hidden) onAppPause(); else onAppResume(); });
  window.addEventListener('pagehide', onAppPause);
  window.addEventListener('pageshow', onAppResume);
  ['pointerdown', 'touchstart', 'click'].forEach(ev => {
    document.addEventListener(ev, () => unlock(), { once: true, passive: true });
  });

  FCS.audio = {
    getPrefs: () => ({ ...prefs }),
    unlock,
    setGameTheme,
    setMusicEnabled,
    setSfxEnabled,
    setMusicVolume,
    setSfxVolume,
    playSfx,
    speakCantonese,
    onAppPause,
    onAppResume
  };
})(window.FCS = window.FCS || {});
