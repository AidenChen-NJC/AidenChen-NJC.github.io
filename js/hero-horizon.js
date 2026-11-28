/*
 * Project Hub — home hero card: dotted horizon.
 * Values locked 2026-11-28 from sandbox/home-hero.html.
 *  - Canvas: limb of a large dotted sphere, slow rotation, rim glow, sun flare.
 *  - Card: clip-path inset opens to full-bleed over the first 750px of scroll (500px at ≤720px)
 *    (ease-out cubic). Insets scale down with viewport width.
 * Rendering pauses when the card is off-screen or the tab is hidden.
 */
(function () {
  'use strict';

  const card = document.getElementById('hero-card');
  const cv = document.getElementById('hero-horizon');
  if (!card || !cv) return;
  const ctx = cv.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const P = { speed: 0.9, density: 25, size: 1.3, curve: 1.35, tilt: 0.24, glow: 0.75, sun: 0.75, halo: 0.234 };
  const BG = '#1A1114', FG = [236, 236, 241], AC = [196, 106, 117];
  // Sun travels left → right along the rim in steps ("erratic forward movement"):
  // each step moves fwd (fraction of the arc) over stepDur s with ease-in-out, holds hold s,
  // and with probability pBack is followed by a slide back of back × that step. jitter randomises
  // step size and timing; fwdSpeed scales forward steps only (back keeps stepDur); couple ties brightness to speed. Waits pause after each pass.
  // Locked 2026-11-28 from sandbox/sun-sweep.html (step mode).
  const SUN = { fwd: 0.06, pBack: 0.5, back: 0.8, stepDur: 2, fwdSpeed: 0.8, hold: 0, jitter: 0.7, span: 0.74, fade: 0.1, pause: 0.5, couple: 1 };
  const HORIZON = { landscape: 0.5, portrait: 0.61 };
  const CLIP = { insetX: 84, insetB: 100, radius: 10, expand: 750, refWidth: 1440 };
  // ≤720px: fixed px, locked 2026-11-28 from sandbox/mobile-horizon-size.html. expand must match tokens.css.
  const CLIP_M = { insetX: 24, insetB: 26, expand: 500 };
  const mobile = matchMedia('(max-width: 720px)');
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

  let W = 0, H = 0, t = 0, last = 0, raf = 0, visible = true;
  // First pass starts partway along (10–40%) so the sun is visible on load.
  const sun = { x: 0.1 + Math.random() * 0.3, v: 0, phase: 'hold', from: 0, to: 0, t0: 0, dur: 1, until: 0, lastFwd: 0, back: false };
  const ease = u => u * u * u * (u * (u * 6 - 15) + 10);
  const dease = u => 30 * u * u * (1 - u) * (1 - u);
  const jit = () => 1 + SUN.jitter * (Math.random() * 2 - 1);

  function planStep() {
    let to, base = SUN.stepDur;
    if (sun.back) { to = Math.max(0, sun.x - SUN.back * sun.lastFwd); sun.back = false; }
    else {
      sun.lastFwd = Math.max(0.005, SUN.fwd * jit());
      to = sun.x + sun.lastFwd;
      base = SUN.stepDur / SUN.fwdSpeed;
      sun.back = Math.random() < SUN.pBack;
    }
    Object.assign(sun, { phase: 'move', from: sun.x, to, t0: t,
      dur: Math.max(0.15, base * (1 + 0.5 * SUN.jitter * (Math.random() * 2 - 1))) });
  }

  function stepSun() {
    if (sun.phase === 'wait') {
      if (t >= sun.until) { Object.assign(sun, { x: 0, back: false }); planStep(); }
      return;
    }
    if (sun.phase === 'hold') { sun.v = 0; if (t >= sun.until) planStep(); return; }
    const u = (t - sun.t0) / sun.dur;
    if (u < 1) {
      sun.x = sun.from + (sun.to - sun.from) * ease(u);
      sun.v = (sun.to - sun.from) * dease(u) / sun.dur;
    } else {
      sun.x = sun.to; sun.v = 0;
      Object.assign(sun, { phase: 'hold', until: t + SUN.hold * jit() });
    }
    if (sun.x >= 1) Object.assign(sun, { phase: 'wait', until: t + SUN.pause, x: 1, v: 0 });
  }

  function draw() {
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, W, H);
    const R = W * 0.55 * P.curve, cx = W / 2, cy = H * (H > W ? HORIZON.portrait : HORIZON.landscape) + R;
    const n = P.density, rot = t * 0.05 * P.speed;
    const ct = Math.cos(P.tilt), st = Math.sin(P.tilt);

    for (let i = 1; i < n; i++) {
      const lat = -Math.PI / 2 + Math.PI * i / n, cl = Math.cos(lat), sl = Math.sin(lat);
      const m = Math.max(6, Math.round(n * 2 * cl));
      for (let j = 0; j < m; j++) {
        const lon = (j / m) * Math.PI * 2 + rot;
        const x = cl * Math.cos(lon), z0 = cl * Math.sin(lon);
        const y = sl * ct - z0 * st, z = sl * st + z0 * ct;
        if (z <= 0) continue;
        const sx = cx + R * x, sy = cy - R * y;
        if (sy < 0 || sy > H || sx < 0 || sx > W) continue;
        ctx.fillStyle = rgba(FG, 0.2 + 0.55 * (1 - z) * (1 - z));
        ctx.fillRect(sx, sy, P.size, P.size);
      }
    }

    for (const [lw, a] of [[60, 0.04], [24, 0.08], [8, 0.18], [1.5, 0.9]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, R, Math.PI, 2 * Math.PI);
      ctx.strokeStyle = rgba(lw < 2 ? FG : AC, a * P.glow);
      ctx.lineWidth = lw;
      ctx.stroke();
    }

    if (!reduced && sun.phase === 'wait') return;
    const a = reduced ? -0.55 : -SUN.span + 2 * SUN.span * sun.x;
    const vn = Math.max(-1, Math.min(1, sun.v / (SUN.fwd * 1.875 / SUN.stepDur)));
    const k = reduced ? 1 : Math.min(1.6, Math.max(0.35, 1 + SUN.couple * 0.6 * vn));
    const fade = Math.min(1, Math.max(0, (SUN.span - Math.abs(a)) / SUN.fade)) * k;
    const ang = -Math.PI / 2 + a;
    const sx = cx + R * Math.cos(ang), sy = cy + R * Math.sin(ang);
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, W * 0.18 * P.sun * P.halo);
    g.addColorStop(0, rgba(FG, Math.min(1, 0.9 * P.sun * fade)));
    g.addColorStop(0.15, rgba(AC, 0.35 * P.sun * fade));
    g.addColorStop(1, rgba(AC, 0));
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
  }

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = card.getBoundingClientRect();
    W = r.width; H = r.height;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function loop(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000);
    t += dt;
    last = now;
    stepSun();
    draw();
    if (visible && !document.hidden) raf = requestAnimationFrame(loop);
  }

  function start() {
    if (raf || reduced || !visible || document.hidden) return;
    last = performance.now();
    raf = requestAnimationFrame(loop);
  }

  function clip() {
    if (reduced) { card.style.clipPath = ''; return; }
    const m = mobile.matches;
    const p = Math.min(1, Math.max(0, window.scrollY / (m ? CLIP_M.expand : CLIP.expand)));
    const k = Math.pow(1 - p, 3);
    const s = Math.min(1, window.innerWidth / CLIP.refWidth);
    const ix = m ? CLIP_M.insetX : CLIP.insetX * s, ib = m ? CLIP_M.insetB : CLIP.insetB * s;
    card.style.clipPath =
      `inset(0px ${(ix * k).toFixed(2)}px ${(ib * k).toFixed(2)}px round ${(CLIP.radius * k).toFixed(2)}px)`;
  }

  new ResizeObserver(resize).observe(card);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; start(); }).observe(card);
  document.addEventListener('visibilitychange', start);
  window.addEventListener('scroll', clip, { passive: true });
  window.addEventListener('resize', clip, { passive: true });
  clip();
  start();
})();
