/*
 * Project Hub — home hero card: dotted horizon + a wandering planet.
 * Planet + clip values locked 2026-11-28 (sandbox/home-hero.html, sandbox/mobile-horizon-size.html).
 * Wanderer, trail and pieces locked 2026-12-14 from sandbox/hero-pieces.html.
 *  - Canvas: limb of a large dotted sphere, rotation, rim glow.
 *  - Wanderer (= Aiden) crosses the sky in apparent retrograde motion: forward, stall, loop back, stall, forward.
 *    Each loop's size and timing is randomised ("erratic forward movement").
 *  - Every essay and build is left on the wanderer's trail when it reaches that piece's date.
 *    Pieces are read from the page: #writing .dim-row (date in its last span) and #builds .build-card[data-date].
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

  const P = { speed: 2.15, density: 25, size: 1.3, curve: 1.35, tilt: 0.24, glow: 0.75, sun: 0.75, halo: 0.234 };
  // Wanderer path, epicycle model: x = drift + a·sin θ, y = b·sin θ (Z-shaped loops). Backward when a·Ω > v (retro > 1).
  const M = { pass: 60, loops: 4, retro: 2.25, loopH: 0.026, jitter: 0.43, elev: 0.078, span: 0.64, opp: 1.2, pause: 1.3 };
  const D = { from: 0.05, to: 0.95, trail: 0.45, trailW: 1.2, trailLife: 12, ratio: 0.38, bright: 0.85, sync: 1, rise: 0.8, flash: 0.8, near: 0.5 };
  const COLOR = { es: [185, 167, 255], bl: [255, 255, 255] };
  const BG = '#1A1114', FG = [236, 236, 241], AC = [196, 106, 117];
  const HORIZON = { landscape: 0.5, portrait: 0.61 };
  const CLIP = { insetX: 84, insetB: 100, radius: 10, expand: 750, refWidth: 1440 };
  // ≤720px: fixed px, locked 2026-11-28 from sandbox/mobile-horizon-size.html. expand must match tokens.css.
  const CLIP_M = { insetX: 24, insetB: 26, expand: 500 };
  const mobile = matchMedia('(max-width: 720px)');
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = u => u * u * (3 - 2 * u);

  // ---- pieces, read from the page ----
  const month = s => { const m = /(\d{4})\.(\d{2})/.exec(s || ''); return m ? +m[1] * 12 + (+m[2] - 1) : null; };
  const hash = s => { let h = 7; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 100003; return h / 100003; };
  const pieces = [];
  document.querySelectorAll('#writing a.dim-row').forEach(a => {
    const spans = a.querySelectorAll('span');
    const m = month(spans.length ? spans[spans.length - 1].textContent : '');
    const title = (a.querySelector('.essay-title') || a).textContent.trim();
    if (m != null) pieces.push({ k: 'es', m, title });
  });
  document.querySelectorAll('#builds .build-card[data-date]').forEach(a => {
    const m = month(a.dataset.date);
    const title = (a.querySelector('.build-card-title') || a).textContent.trim();
    if (m != null) pieces.push({ k: 'bl', m, title });
  });
  const now = new Date(), M1 = now.getFullYear() * 12 + now.getMonth() + 1;
  const M0 = pieces.length ? Math.min(...pieces.map(p => p.m)) : M1 - 1;
  for (const p of pieces) { p.a = hash(p.title); p.u = D.from + (D.to - D.from) * clamp((p.m + hash(p.title + '.') * 0.9 - M0) / (M1 - M0), 0, 1); }

  const legend = document.createElement('div');
  legend.className = 'hero-legend';
  legend.innerHTML = '<span style="--c:#b9a7ff">Essays</span><span style="--c:#ffffff">Builds</span>';
  card.appendChild(legend);
  const caption = card.querySelector('.hero-caption');

  // ---- wanderer ----
  let W = 0, H = 0, t = 0, last = 0, raf = 0, visible = true;
  const me = { drift: 0, th: 0, Om: 1, a0: 0, a1: 0, b0: 0, b1: 0, x: 0, y: 0, k: 1, phase: 'run', until: 0, waitAt: 0, trail: [] };
  const rj = () => 1 + M.jitter * (Math.random() * 2 - 1);

  function newCycle(first) {
    const v = 1 / M.pass, Om = 2 * Math.PI / ((M.pass / M.loops) * rj());
    const a = Math.max(0, M.retro * rj()) * v / Om, b = M.loopH * rj() * (Math.random() < 0.5 ? -1 : 1);
    me.a0 = first ? a : me.a1; me.b0 = first ? b : me.b1;
    me.a1 = a; me.b1 = b; me.Om = Om;
  }

  function resetPass() {
    Object.assign(me, { drift: 0, th: 0, x: 0, y: 0, phase: 'run', trail: [] });
    newCycle(true);
    pieces.forEach(p => p.born = null);
  }

  function step(dt, quiet) {
    if (me.phase === 'wait') { if (t >= me.until) resetPass(); return; }
    me.drift += dt / M.pass;
    me.th += me.Om * dt;
    if (me.th >= 2 * Math.PI) { me.th -= 2 * Math.PI; newCycle(false); }
    const f = smooth(me.th / (2 * Math.PI));
    me.x = me.drift + (me.a0 + (me.a1 - me.a0) * f) * Math.sin(me.th);
    me.y = -(me.b0 + (me.b1 - me.b0) * f) * Math.sin(me.th);
    me.k = 1 + M.opp * 0.5 * (1 - Math.cos(me.th));
    const L = me.trail[me.trail.length - 1];
    if (!L || t - L.t > 0.05) me.trail.push({ x: me.x, y: me.y, t });
    if (D.trailLife > 0) while (me.trail.length && t - me.trail[0].t > D.trailLife) me.trail.shift();
    for (const p of pieces) if (p.born == null && me.x >= p.u) Object.assign(p, { born: quiet ? -999 : t, bx: me.x, by: me.y });
    if (me.x >= 1) Object.assign(me, { phase: 'wait', until: t + M.pause, waitAt: t });
  }

  // Start partway along (15–40%; 97% under reduced motion) so the sky already holds some pieces on load.
  function warmUp(target) {
    resetPass();
    for (let i = 0; i < 20000 && me.x < target && me.phase === 'run'; i++) { t += 1 / 30; step(1 / 30, true); }
  }

  function glowAt(x, y, rad, ring, k) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, rgba(FG, Math.min(1, 0.9 * k)));
    g.addColorStop(0.15, rgba(ring, Math.min(1, 0.35 * k)));
    g.addColorStop(1, rgba(ring, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  function draw() {
    if (!W || !H) return;
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, W, H);
    const portrait = H > W;
    const R = W * 0.55 * P.curve, cx = W / 2, cy = H * (portrait ? HORIZON.portrait : HORIZON.landscape) + R;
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

    const toXY = (x, y) => {
      const ang = -Math.PI / 2 - M.span + 2 * M.span * x, rr = R + (M.elev + y) * W;
      return [cx + rr * Math.cos(ang), cy + rr * Math.sin(ang)];
    };
    const endFade = me.phase === 'wait' ? Math.max(0, 1 - (t - me.waitAt) / Math.max(0.2, M.pause * 0.8)) : 1;
    const edge = x => clamp(Math.min(x, 1 - x) / 0.03, 0, 1);

    if (me.trail.length > 1) {
      ctx.lineWidth = D.trailW;
      ctx.lineCap = 'round';
      let prev = toXY(me.trail[0].x, me.trail[0].y);
      for (let i = 1; i < me.trail.length; i++) {
        const p = me.trail[i], q = toXY(p.x, p.y);
        const life = D.trailLife > 0 ? clamp(1 - (t - p.t) / D.trailLife, 0, 1) : 1;
        const al = D.trail * 0.6 * life * endFade * edge(p.x);
        if (al > 0.004) {
          ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(q[0], q[1]);
          ctx.strokeStyle = rgba(AC, al); ctx.stroke();
        }
        prev = q;
      }
    }

    const rad = W * 0.18 * P.sun * P.halo * (portrait ? 1.3 : 1);
    const [mx, my] = toXY(me.x, me.y);
    ctx.globalCompositeOperation = 'lighter';
    for (const p of pieces) {
      if (p.born == null) continue;
      const age = t - p.born, [x, y] = toXY(p.bx, p.by);
      let k = D.bright * clamp(age / D.rise, 0, 1) * endFade;
      k *= 1 + D.flash * Math.exp(-age / 0.5);
      k *= 1 + D.sync * (me.k - 1);
      if (me.phase === 'run') k *= 1 + D.near * Math.exp(-((x - mx) ** 2 + (y - my) ** 2) / (rad * rad * 4));
      glowAt(x, y, rad * D.ratio * (0.85 + p.a * 0.3), COLOR[p.k], P.sun * k);
    }
    if (me.phase === 'run') glowAt(mx, my, rad * Math.sqrt(me.k), AC, P.sun * me.k * edge(me.x));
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
    step(dt, false);
    draw();
    if (visible && !document.hidden) raf = requestAnimationFrame(loop);
  }

  function start() {
    if (raf || reduced || !visible || document.hidden) return;
    last = performance.now();
    raf = requestAnimationFrame(loop);
  }

  function clip() {
    const m = mobile.matches;
    if (reduced) { card.style.clipPath = ''; legend.style.left = ''; if (caption) caption.style.right = caption.style.bottom = ''; return; }
    const p = Math.min(1, Math.max(0, window.scrollY / (m ? CLIP_M.expand : CLIP.expand)));
    const k = Math.pow(1 - p, 3);
    const s = Math.min(1, window.innerWidth / CLIP.refWidth);
    const ix = m ? CLIP_M.insetX : CLIP.insetX * s, ib = m ? CLIP_M.insetB : CLIP.insetB * s;
    card.style.clipPath =
      `inset(0px ${(ix * k).toFixed(2)}px ${(ib * k).toFixed(2)}px round ${(CLIP.radius * k).toFixed(2)}px)`;
    const pad = m ? 16 : 24;
    legend.style.left = `${(ix * k + pad).toFixed(2)}px`;
    if (caption) { caption.style.right = `${(ix * k + pad).toFixed(2)}px`; caption.style.bottom = `${(ib * k + pad).toFixed(2)}px`; }
  }

  warmUp(reduced ? 0.97 : 0.15 + Math.random() * 0.25);
  new ResizeObserver(resize).observe(card);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; start(); }).observe(card);
  document.addEventListener('visibilitychange', start);
  window.addEventListener('scroll', clip, { passive: true });
  window.addEventListener('resize', clip, { passive: true });
  clip();
  start();
})();
