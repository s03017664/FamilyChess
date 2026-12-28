/* ============================================================================
 * 親子棋館 v3.0.0 — Visual FX Engine (Particles, Confetti, Ripples, Slashes, Hints)
 * ============================================================================ */
(function (FCS) {
  'use strict';

  let particles = [];
  let confetti = [];
  let ripples = [];
  let slashes = [];
  let pawPrints = [];
  let floatingTexts = [];
  let shakeUntil = 0;
  let shakeIntensity = 0;

  function animOn() {
    return FCS.getPrefs().animationsEnabled !== false;
  }

  function clearAll() {
    particles = [];
    confetti = [];
    ripples = [];
    slashes = [];
    pawPrints = [];
    floatingTexts = [];
    shakeUntil = 0;
  }

  function spawnSplash(x, y, cellSize, n = 18) {
    if (!animOn()) return;
    ripples.push({ x, y, r: cellSize * 0.14, maxR: cellSize * 0.82, alpha: 0.92, color: '#e0f2fe' });
    ripples.push({ x, y, r: cellSize * 0.06, maxR: cellSize * 0.56, alpha: 0.82, color: '#38bdf8' });
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.35;
      const sp = 1.6 + Math.random() * 2.8;
      particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.7,
        gravity: 0.12, size: 2.4 + Math.random() * 3.5,
        color: i % 2 === 0 ? '#bae6fd' : '#ffffff',
        life: 1, decay: 0.028 + Math.random() * 0.015
      });
    }
  }

  function spawnElephantStomp(x, y, cellSize) {
    if (!animOn()) return;
    shakeUntil = performance.now() + 250;
    shakeIntensity = 5.5;
    ripples.push({ x, y, r: cellSize * 0.2, maxR: cellSize * 1.1, alpha: 0.9, color: '#92400e' });
    ripples.push({ x, y, r: cellSize * 0.1, maxR: cellSize * 0.74, alpha: 0.85, color: '#fbbf24' });
    for (let i = 0; i < 20; i++) {
      const a = (Math.PI * 2 * i) / 20, sp = 1.4 + Math.random() * 2.8;
      particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.6,
        gravity: 0.09, size: 3.5 + Math.random() * 4,
        color: i % 2 === 0 ? '#a8a29e' : '#d6b67c',
        life: 1, decay: 0.024 + Math.random() * 0.014
      });
    }
  }

  function spawnClawSlash(x1, y1, x2, y2, color) {
    if (animOn()) slashes.push({ x1, y1, x2, y2, color: color || '#fb923c', life: 1, decay: 0.045 });
  }

  function spawnPawPrint(x, y) {
    if (animOn()) pawPrints.push({ x, y, life: 0.85, decay: 0.022 });
  }

  function spawnDust(x, y, cellSize, color = '#d6c39b', n = 10) {
    if (!animOn()) return;
    ripples.push({ x, y, r: cellSize * 0.16, maxR: cellSize * 0.65, alpha: 0.68, color });
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 0.8 + Math.random() * 2.1;
      particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.4,
        gravity: 0.04, size: 2.2 + Math.random() * 2.8,
        color, life: 1, decay: 0.032 + Math.random() * 0.015
      });
    }
  }

  function spawnCaptureBurst(x, y, cellSize, isWarm) {
    if (!animOn()) return;
    const cols = isWarm ? ['#ef4444', '#fca5a5', '#fde047', '#fff'] : ['#3b82f6', '#93c5fd', '#fde047', '#fff'];
    ripples.push({ x, y, r: cellSize * 0.15, maxR: cellSize * 0.92, alpha: 0.92, color: '#facc15' });
    for (let i = 0; i < 22; i++) {
      const a = (Math.PI * 2 * i) / 22 + (Math.random() - 0.5) * 0.3;
      const sp = 1.8 + Math.random() * 3.6;
      particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.8,
        gravity: 0.08, size: 3 + Math.random() * 3.8,
        color: cols[i % cols.length], life: 1, decay: 0.024 + Math.random() * 0.014
      });
    }
  }

  function spawnConfetti(count = 55) {
    if (!animOn()) return;
    const canvas = document.getElementById('boardCanvas');
    if (!canvas) return;
    const w = parseFloat(canvas.style.width) || 360;
    const h = parseFloat(canvas.style.height) || 360;
    const colors = ['#facc15', '#ef4444', '#38bdf8', '#4ade80', '#c084fc', '#fb923c', '#ffffff'];
    for (let i = 0; i < count; i++) {
      confetti.push({
        x: w * (0.15 + Math.random() * 0.7),
        y: h * (0.15 + Math.random() * 0.25),
        vx: (Math.random() - 0.5) * 6.5,
        vy: -3.5 - Math.random() * 5.0,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.25,
        w: 5 + Math.random() * 5,
        h: 3 + Math.random() * 3,
        color: colors[i % colors.length],
        life: 1,
        decay: 0.008 + Math.random() * 0.007
      });
    }
  }

  function spawnFloatingText(x, y, text, color = '#991b1b') {
    if (!animOn() && text !== '將軍！' && text !== 'Check!') return;
    floatingTexts.push({ x, y, vy: -0.95, text, color, life: 1, decay: 0.017 });
  }

  function spawnRipple(x, y, r, maxR, alpha, color) {
    if (animOn()) ripples.push({ x, y, r, maxR, alpha, color });
  }

  function spawnSoftHalo(x, y, cellSize, color = '#fde047') {
    if (!animOn()) return;
    ripples.push({ x, y, r: cellSize * 0.14, maxR: cellSize * 0.72, alpha: 0.8, color });
    ripples.push({ x, y, r: cellSize * 0.06, maxR: cellSize * 0.45, alpha: 0.62, color: '#ffffff' });
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8 + Math.random() * 0.3;
      const sp = 0.7 + Math.random() * 1.4;
      particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.3,
        gravity: 0.02, size: 1.8 + Math.random() * 2.1,
        color: i % 2 === 0 ? color : '#fffbeb',
        life: 0.85, decay: 0.036 + Math.random() * 0.014
      });
    }
  }

  function spawnJetTrail(x1, y1, x2, y2, color = '#38bdf8') {
    if (!animOn()) return;
    slashes.push({ x1, y1, x2, y2, color, life: 1, decay: 0.032 });
    const steps = 10;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = x1 + (x2 - x1) * t;
      const py = y1 + (y2 - y1) * t;
      particles.push({
        x: px + (Math.random() - 0.5) * 4, y: py + (Math.random() - 0.5) * 4,
        vx: (Math.random() - 0.5) * 0.7, vy: (Math.random() - 0.5) * 0.7,
        gravity: 0, size: 2.2 + Math.random() * 2.4,
        color: i % 2 === 0 ? '#ffffff' : color,
        life: 0.9, decay: 0.035 + Math.random() * 0.015
      });
    }
  }

  function spawnExplosion(x, y, cellSize) {
    if (!animOn()) return;
    shakeUntil = performance.now() + 220;
    shakeIntensity = 4.5;
    ripples.push({ x, y, r: cellSize * 0.12, maxR: cellSize * 1.05, alpha: 0.95, color: '#f97316' });
    ripples.push({ x, y, r: cellSize * 0.08, maxR: cellSize * 0.7, alpha: 0.9, color: '#fef08a' });
    const cols = ['#ef4444', '#f97316', '#facc15', '#ffffff', '#64748b'];
    for (let i = 0; i < 26; i++) {
      const a = (Math.PI * 2 * i) / 26 + (Math.random() - 0.5) * 0.3;
      const sp = 1.6 + Math.random() * 3.8;
      particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.8,
        gravity: 0.08, size: 2.6 + Math.random() * 4.0,
        color: cols[i % cols.length], life: 1, decay: 0.025 + Math.random() * 0.015
      });
    }
  }

  function spawnCardShimmer(x, y, w, h, color = '#fde047') {
    if (!animOn()) return;
    for (let i = 0; i < 14; i++) {
      const px = x + Math.random() * w;
      const py = y + Math.random() * h;
      particles.push({
        x: px, y: py, vx: (Math.random() - 0.5) * 1.1, vy: -0.6 - Math.random() * 1.1,
        gravity: -0.01, size: 1.8 + Math.random() * 2.4,
        color: i % 2 === 0 ? color : '#ffffff',
        life: 0.95, decay: 0.03 + Math.random() * 0.015
      });
    }
  }

  function applyShake(wrapperEl, now) {
    if (!wrapperEl) return;
    if (animOn() && now < shakeUntil) {
      wrapperEl.style.transform = `translate(${((Math.random() - 0.5) * shakeIntensity * 2).toFixed(1)}px, ${((Math.random() - 0.5) * shakeIntensity * 2).toFixed(1)}px)`;
    } else if (wrapperEl.style.transform) {
      wrapperEl.style.transform = '';
    }
  }

  function drawPawPrints(ctx) {
    for (const pp of pawPrints) {
      ctx.save();
      ctx.globalAlpha = pp.life;
      ctx.fillStyle = '#9a3412';
      ctx.beginPath();
      ctx.arc(pp.x, pp.y, 4, 0, Math.PI * 2);
      ctx.arc(pp.x - 5, pp.y - 5, 2, 0, Math.PI * 2);
      ctx.arc(pp.x, pp.y - 7, 2, 0, Math.PI * 2);
      ctx.arc(pp.x + 5, pp.y - 5, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function stepAndDraw(ctx, cellSize) {
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.r += (rp.maxR - rp.r) * 0.14;
      rp.alpha -= 0.03;
      if (rp.alpha <= 0) { ripples.splice(i, 1); continue; }
      ctx.save();
      ctx.strokeStyle = rp.color;
      ctx.globalAlpha = rp.alpha;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (let i = slashes.length - 1; i >= 0; i--) {
      const sl = slashes[i];
      sl.life -= sl.decay;
      if (sl.life <= 0) { slashes.splice(i, 1); continue; }
      ctx.save();
      ctx.globalAlpha = sl.life;
      ctx.strokeStyle = sl.color;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sl.x1 - 5, sl.y1 - 5); ctx.lineTo(sl.x2 - 5, sl.y2 - 5);
      ctx.moveTo(sl.x1 + 5, sl.y1 + 5); ctx.lineTo(sl.x2 + 5, sl.y2 + 5);
      ctx.stroke();
      ctx.restore();
    }

    for (let i = pawPrints.length - 1; i >= 0; i--) {
      pawPrints[i].life -= pawPrints[i].decay;
      if (pawPrints[i].life <= 0) pawPrints.splice(i, 1);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx; pt.y += pt.vy; pt.vy += pt.gravity; pt.life -= pt.decay;
      if (pt.life <= 0) { particles.splice(i, 1); continue; }
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (let i = confetti.length - 1; i >= 0; i--) {
      const cf = confetti[i];
      cf.x += cf.vx; cf.y += cf.vy; cf.vy += 0.14; cf.vx *= 0.99; cf.rot += cf.vRot; cf.life -= cf.decay;
      if (cf.life <= 0) { confetti.splice(i, 1); continue; }
      ctx.save();
      ctx.globalAlpha = Math.min(1, cf.life * 1.4);
      ctx.translate(cf.x, cf.y);
      ctx.rotate(cf.rot);
      ctx.fillStyle = cf.color;
      ctx.fillRect(-cf.w / 2, -cf.h / 2, cf.w, cf.h);
      ctx.restore();
    }

    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.y += ft.vy; ft.life -= ft.decay;
      if (ft.life <= 0) { floatingTexts.splice(i, 1); continue; }
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life);
      ctx.font = `900 ${Math.max(14, Math.floor(cellSize * 0.36))}px ${FCS.FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#ffffff';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  FCS.fx = {
    clearAll,
    spawnSplash,
    spawnElephantStomp,
    spawnClawSlash,
    spawnPawPrint,
    spawnDust,
    spawnCaptureBurst,
    spawnConfetti,
    spawnFloatingText,
    spawnRipple,
    spawnSoftHalo,
    spawnJetTrail,
    spawnExplosion,
    spawnCardShimmer,
    applyShake,
    drawPawPrints,
    stepAndDraw
  };
})(window.FCS = window.FCS || {});
