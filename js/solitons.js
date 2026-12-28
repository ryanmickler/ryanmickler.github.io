/*
 * Figs. 4 and 5: Benjamin–Ono solitons scattering.
 *
 *     u_t + 2 u u_x + H u_xx = 0,   H = Hilbert transform (Fourier symbol i·sgn k).
 *
 * Exact N-soliton solution (rational, with poles in the upper half-plane):
 *     u(x, t) = Σ_j 2 Im z_j / |x − z_j|²,
 *     dz_j/dt = −2i [ Σ_{k≠j} 1/(z_j − z_k) − Σ_k 1/(z_j − z̄_k) ],
 * a first-order form of the rational Calogero–Moser system. A lone pole at
 * X + i/c is a Lorentzian soliton of height 2c travelling at speed c.
 * Plugging the ansatz into the PDE leaves a residual at round-off level.
 *
 * Fig. 4 integrates the pole dynamics for three waves. Fig. 5 uses the closed
 * form for two: the poles are the roots of
 *     (z − q₁)(z − q₂) = 4/(c₁ − c₂)²,   q_j = c_j t + a_j + i/c_j,
 * so each wave sits at q_j + 4/((c₁ − c₂)²(q_j − q_k)) + …: it lags its incoming
 * line before the collision, leads it afterwards, and the offset decays like
 * 4/((c₁ − c₂)³ t). The asymptotic phase shift is exactly zero.
 */
(() => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // --------------------------------------------------------- shared math

  // Poles are packed as [Re z_0, Im z_0, Re z_1, Im z_1, …].
  function u(z, x) {
    let s = 0;
    for (let j = 0; j < z.length; j += 2) {
      const dx = x - z[j], y = z[j + 1];
      s += (2 * y) / (dx * dx + y * y);
    }
    return s;
  }

  // Poles ranked by speed 1/Im z (fastest first): rank k carries wave k's identity.
  function ranked(z) {
    const idx = [];
    for (let j = 0; j < z.length / 2; j++) idx.push(j);
    return idx.sort((p, q) => z[2 * p + 1] - z[2 * q + 1]);
  }

  const smooth = (e0, e1, x) => {
    const s = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
    return s * s * (3 - 2 * s);
  };
  // How cleanly pole j is a free soliton of speed c: 1 when its speed matches.
  const clean = (z, j, c) => 1 - smooth(0.08, 0.3, Math.abs(1 / z[2 * j + 1] - c) / c);

  // N waves, integrated from far in the past with RK4.
  function poleDynamics(C, A, T_FAR = -2000) {
    const N = C.length, m = 2 * N, DT = 0.02;
    const k1 = new Float64Array(m), k2 = new Float64Array(m), k3 = new Float64Array(m), k4 = new Float64Array(m);
    const tmp = new Float64Array(m);
    function deriv(z, out) {
      for (let j = 0; j < N; j++) {
        const xr = z[2 * j], xi = z[2 * j + 1];
        let sr = 0, si = 0;
        for (let k = 0; k < N; k++) {
          const yr = z[2 * k], yi = z[2 * k + 1];
          let a = xr - yr, b, d;
          if (k !== j) {                       // + 1/(z_j − z_k)
            b = xi - yi; d = a * a + b * b;
            sr += a / d; si -= b / d;
          }
          b = xi + yi; d = a * a + b * b;      // − 1/(z_j − z̄_k)
          sr -= a / d; si += b / d;
        }
        out[2 * j] = 2 * si;                   // ż = −2i·s
        out[2 * j + 1] = -2 * sr;
      }
    }
    function rk4(z, h) {
      deriv(z, k1);
      for (let i = 0; i < m; i++) tmp[i] = z[i] + 0.5 * h * k1[i];
      deriv(tmp, k2);
      for (let i = 0; i < m; i++) tmp[i] = z[i] + 0.5 * h * k2[i];
      deriv(tmp, k3);
      for (let i = 0; i < m; i++) tmp[i] = z[i] + h * k3[i];
      deriv(tmp, k4);
      for (let i = 0; i < m; i++) z[i] += (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
    }
    const make = (t, z) => ({
      t, z, dt: DT,
      step() { rk4(this.z, DT); this.t += DT; },
      clone() { return make(this.t, this.z.slice()); },
    });
    // Start far apart, so the incoming state is clean, then run up to t0.
    return (t0) => {
      const z = new Float64Array(m);
      for (let j = 0; j < N; j++) { z[2 * j] = C[j] * T_FAR + A[j]; z[2 * j + 1] = 1 / C[j]; }
      let t = T_FAR;
      while (t < t0 - 200) { rk4(z, 0.1); t += 0.1; }     // far apart: nearly free motion
      while (t < t0) { rk4(z, DT); t += DT; }
      return make(t, z);
    };
  }

  // Two waves, in closed form.
  function twoSolitons(C, A) {
    const [c1, c2] = C, [a1, a2] = A;
    const K = 4 / ((c1 - c2) * (c1 - c2));
    const at = (t, out = new Float64Array(4)) => {
      // q1, q2 are the free paths; the poles are m ± √(h² + K).
      const q1r = c1 * t + a1, q1i = 1 / c1, q2r = c2 * t + a2, q2i = 1 / c2;
      const mr = (q1r + q2r) / 2, mi = (q1i + q2i) / 2;
      const hr = (q1r - q2r) / 2, hi = (q1i - q2i) / 2;
      const dr = hr * hr - hi * hi + K, di = 2 * hr * hi;
      const r = Math.hypot(dr, di);
      const sr = Math.sqrt((r + dr) / 2), si = (di < 0 ? -1 : 1) * Math.sqrt(Math.max(0, (r - dr) / 2));
      out[0] = mr + sr; out[1] = mi + si; out[2] = mr - sr; out[3] = mi - si;
      return out;
    };
    const make = (t) => ({
      t, z: at(t), dt: 0.02,
      step() { this.t += this.dt; at(this.t, this.z); },
      clone() { return make(this.t); },
    });
    return { start: make, at };
  }

  // -------------------------------------------------------------- figure

  function solitonFigure(cfg) {
    const canvas = document.getElementById(cfg.canvas);
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext('2d');
    const playBtn = document.getElementById(cfg.play);
    const resetBtn = document.getElementById(cfg.reset);
    const tOut = document.getElementById(cfg.tOut);

    const { C, A, V } = cfg;
    const N = C.length;
    const [T_START, T_END] = cfg.time;
    const DEPTH = cfg.depth;            // time span of history shown
    const [XI_MIN, XI_MAX] = cfg.xi;
    const U_MAX = cfg.uMax;
    const SNAP_DT = 0.25, SLICE_EVERY = 8;   // a ridgeline every 2 time units
    const SPEED = 2.4;                  // simulated time per second
    const HOLD_MS = 5000;

    function stepTo(st, tTarget) {
      const sim = st.sim;
      while (sim.t < tTarget - 1e-9) {
        sim.step();
        if (sim.t >= st.nextSnap - 1e-9) {
          const n = Math.round(st.nextSnap / SNAP_DT);
          st.snaps.push({ t: sim.t, z: sim.z.slice(), slice: n % SLICE_EVERY === 0 });
          st.nextSnap += SNAP_DT;
          while (st.snaps.length && st.snaps[0].t < sim.t - DEPTH - 1) st.snaps.shift();
        }
      }
    }

    // The state at T_START with the history just before it, computed once.
    const start = (() => {
      const sim = cfg.start(T_START - DEPTH - 1);
      const st = { sim, snaps: [], nextSnap: Math.ceil(sim.t / SNAP_DT) * SNAP_DT };
      stepTo(st, T_START);
      return st;
    })();
    const clone = (s) => ({
      sim: s.sim.clone(), nextSnap: s.nextSnap,
      snaps: s.snaps.map((p) => ({ t: p.t, z: p.z.slice(), slice: p.slice })),
    });

    // Fig. 5's strip: each wave's offset from its incoming line, on a stretched
    // time axis out to ±T_AXIS, from the closed form.
    const T_AXIS = 1000, T_SCALE = 5;
    const offsetCurve = cfg.strip === 'offset' ? (() => {
      const tauMax = Math.asinh(T_AXIS / T_SCALE), out = [];
      for (let i = 0; i <= 600; i++) {
        const t = T_SCALE * Math.sinh(-tauMax + (2 * tauMax * i) / 600);
        const z = cfg.at(t), order = ranked(z);
        out.push({ t, d: C.map((c, k) => z[2 * order[k]] - (c * t + A[k])), a: C.map((c, k) => clean(z, order[k], c)) });
      }
      return out;
    })() : null;

    let st;
    let carry = 0;
    let phase = 'run';         // run | hold | out
    let phaseT = 0;
    let fade = 1, fadeTarget = 1;
    let playing = !reduceMotion.matches;
    let visible = true;
    let running = false;
    let lastT = 0;
    let colors = {};
    let W = 0, H = 0, dpr = 1;

    function reset() {
      st = clone(start);
      carry = 0;
      phase = 'run';
    }

    function advance(dtSim) {
      const DT = st.sim.dt;
      carry += dtSim;
      const n = Math.floor(carry / DT);
      if (n > 0) {
        stepTo(st, Math.min(T_END, st.sim.t + n * DT));
        carry -= n * DT;
      }
    }

    // ------------------------------------------------------------ drawing

    function readColors() {
      const cs = getComputedStyle(document.documentElement);
      const get = (name) => cs.getPropertyValue(name).trim();
      const palette = [get('--lr1'), get('--lr2'), get('--lr3')];
      colors = {
        bg: get('--bg-sunk'), ink: get('--ink'), muted: get('--muted'), faint: get('--faint'),
        wave: cfg.colors.map((i) => palette[i]),
      };
    }

    function resize() {
      const r = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(1, Math.round(r.width));
      H = Math.max(1, Math.round(r.height));
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      draw();
    }

    function draw() {
      if (!W || !H || !st) return;
      const t = st.sim.t, z = st.sim.z, snaps = st.snaps;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      ctx.fillStyle = colors.bg;
      ctx.fillRect(0, 0, W, H);

      const padX = 14, padTop = 10, padBottom = 12;
      const stripH = cfg.strip === 'offset' ? Math.max(64, H * 0.3) : Math.max(34, H * 0.14);
      const axisY = H - padBottom;                        // bottom of the strip
      const base0 = axisY - stripH - 8;                   // baseline of the current slice
      const amp = (H * (cfg.strip === 'offset' ? 0.2 : 0.24)) / U_MAX;
      const dy = (base0 - padTop - U_MAX * amp) / DEPTH;  // px per unit of time, going up
      const span = XI_MAX - XI_MIN;
      const toX = (xi) => padX + ((xi - XI_MIN) / span) * (W - 2 * padX);
      const baseY = (s) => base0 - (t - s) * dy;
      const step = 1.5;
      const cols = Math.ceil((W - 2 * padX) / step) + 1;

      const slicePath = (zz, ts, by) => {
        const p = new Path2D();
        for (let c = 0; c < cols; c++) {
          const X = Math.min(padX + c * step, W - padX);
          const xi = XI_MIN + ((X - padX) / (W - 2 * padX)) * span;
          const Y = by - u(zz, xi + V * ts) * amp;
          c ? p.lineTo(X, Y) : p.moveTo(X, Y);
        }
        return p;
      };
      const occlude = (p, by) => {
        const q = new Path2D(p);
        q.lineTo(W - padX, by + 1.5);
        q.lineTo(padX, by + 1.5);
        q.closePath();
        return q;
      };

      ctx.save();
      ctx.globalAlpha = fade;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // Ridgelines, oldest first, so nearer slices hide the ones behind them.
      for (const s of snaps) {
        if (!s.slice) continue;
        const age = t - s.t;
        if (age <= 0.3 || age > DEPTH) continue;
        const by = baseY(s.t);
        const p = slicePath(s.z, s.t, by);
        ctx.globalAlpha = fade;
        ctx.fillStyle = colors.bg;
        ctx.fill(occlude(p, by));
        const k = 1 - age / DEPTH;
        ctx.globalAlpha = fade * (0.1 + 0.45 * k * k);
        ctx.strokeStyle = colors.muted;
        ctx.lineWidth = 1;
        ctx.stroke(p);
      }

      // The present.
      const now = slicePath(z, t, base0);
      ctx.globalAlpha = fade;
      ctx.fillStyle = colors.bg;
      ctx.fill(occlude(now, base0));
      ctx.globalAlpha = fade * 0.07;
      ctx.fillStyle = colors.ink;
      ctx.fill(occlude(now, base0));
      ctx.globalAlpha = fade * 0.9;
      ctx.strokeStyle = colors.ink;
      ctx.lineWidth = 1.5;
      ctx.stroke(now);

      // Lines are clipped to the plot area.
      ctx.save();
      ctx.beginPath();
      ctx.rect(padX, 0, W - 2 * padX, base0 + 2);
      ctx.clip();

      // Each wave's incoming line, x = c t + a, drawn at its asymptotic crest height.
      ctx.setLineDash([3, 4]);
      ctx.lineWidth = 1;
      for (let k = 0; k < N; k++) {
        const s0 = t - DEPTH, crest = 2 * C[k] * amp;
        ctx.globalAlpha = fade * 0.55;
        ctx.strokeStyle = colors.wave[k];
        ctx.beginPath();
        ctx.moveTo(toX((C[k] - V) * s0 + A[k]), baseY(s0) - crest);
        ctx.lineTo(toX((C[k] - V) * t + A[k]), base0 - crest);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Each wave's crest over time, fading while it scatters. Segments are
      // grouped by opacity so each wave costs a handful of strokes.
      const LEVELS = 8;
      ctx.lineWidth = 1.8;
      const pts = snaps.concat([{ t, z }]);
      for (let k = 0; k < N; k++) {
        const paths = Array.from({ length: LEVELS }, () => new Path2D());
        let prev = null;
        for (const s of pts) {
          if (t - s.t > DEPTH) { prev = null; continue; }
          const j = ranked(s.z)[k];
          const x = s.z[2 * j];
          const pt = { X: toX(x - V * s.t), Y: baseY(s.t) - u(s.z, x) * amp, a: clean(s.z, j, C[k]) };
          if (prev) {
            const a = Math.min(prev.a, pt.a);
            if (a > 0.04 && Math.abs(pt.X - prev.X) < 24) {
              const lvl = Math.min(LEVELS - 1, Math.floor(a * LEVELS));
              paths[lvl].moveTo(prev.X, prev.Y);
              paths[lvl].lineTo(pt.X, pt.Y);
            }
          }
          prev = pt;
        }
        ctx.strokeStyle = colors.wave[k];
        for (let l = 0; l < LEVELS; l++) {
          ctx.globalAlpha = fade * ((l + 1) / LEVELS) * 0.95;
          ctx.stroke(paths[l]);
        }
        // Current crest.
        const jn = ranked(z)[k], xn = z[2 * jn];
        ctx.globalAlpha = fade * (0.25 + 0.75 * clean(z, jn, C[k]));
        ctx.fillStyle = colors.wave[k];
        ctx.beginPath();
        ctx.arc(toX(xn - V * t), base0 - u(z, xn) * amp, 3, 0, 2 * Math.PI);
        ctx.fill();
      }
      ctx.restore();

      ctx.font = '10px "IBM Plex Mono", ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      if (cfg.strip === 'offset') drawOffsetStrip(t, padX, axisY - stripH, axisY);
      else drawPoleStrip(t, z, snaps, padX, stripH, axisY, toX);
      ctx.restore();

      tOut.textContent = (t < 0 ? '−' : '') + Math.abs(t).toFixed(1);
    }

    // The upper half-plane, real axis at the bottom; poles coloured by speed rank.
    function drawPoleStrip(t, z, snaps, padX, stripH, axisY, toX) {
      const imScale = (stripH - 6) / (1.1 / C[N - 1]);
      ctx.globalAlpha = fade;
      ctx.strokeStyle = colors.faint;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padX, axisY + 0.5);
      ctx.lineTo(W - padX, axisY + 0.5);
      ctx.stroke();
      ctx.fillStyle = colors.muted;
      ctx.fillText('poles z_j, upper half-plane', padX, axisY - stripH + 10);
      for (const s of snaps) {
        const age = t - s.t;
        if (age > 10) continue;
        const order = ranked(s.z);
        for (let k = 0; k < N; k++) {
          const j = order[k];
          ctx.globalAlpha = fade * 0.4 * (1 - age / 10);
          ctx.fillStyle = colors.wave[k];
          ctx.fillRect(toX(s.z[2 * j] - V * s.t) - 1, axisY - s.z[2 * j + 1] * imScale - 1, 2, 2);
        }
      }
      const order = ranked(z);
      ctx.globalAlpha = fade;
      for (let k = 0; k < N; k++) {
        const j = order[k];
        ctx.beginPath();
        ctx.arc(toX(z[2 * j] - V * t), axisY - z[2 * j + 1] * imScale, 3, 0, 2 * Math.PI);
        ctx.fillStyle = colors.wave[k];
        ctx.fill();
      }
    }

    // Offset of each wave's crest from its incoming line, against a stretched
    // time axis (asinh), with the 1/t law dashed.
    function drawOffsetStrip(t, padX, top, bottom) {
      const tauMax = Math.asinh(T_AXIS / T_SCALE);
      const X = (s) => padX + ((Math.asinh(s / T_SCALE) + tauMax) / (2 * tauMax)) * (W - 2 * padX);
      const mid = top + (bottom - 14 - top) / 2, half = (bottom - 14 - top) / 2 - 4;
      const D = cfg.offsetRange;
      const Y = (d) => mid - Math.max(-1, Math.min(1, d / D)) * half;
      const lead = 4 / Math.pow(C[0] - C[1], 3);   // offset ≈ ±lead / t

      ctx.globalAlpha = fade * 0.05;
      ctx.fillStyle = colors.ink;
      ctx.fillRect(X(T_START), top, X(T_END) - X(T_START), bottom - 14 - top);

      ctx.globalAlpha = fade;
      ctx.strokeStyle = colors.faint;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padX, Math.round(mid) + 0.5);
      ctx.lineTo(W - padX, Math.round(mid) + 0.5);
      ctx.stroke();

      // The leading-order law ±4/((c₁ − c₂)³ t).
      ctx.setLineDash([2, 3]);
      ctx.strokeStyle = colors.muted;
      ctx.globalAlpha = fade * 0.7;
      const tau0 = Math.asinh(lead / D / T_SCALE);   // where the law leaves the strip
      for (const sign of [1, -1]) {
        for (const side of [-1, 1]) {
          ctx.beginPath();
          let first = true;
          for (let i = 0; i <= 200; i++) {
            const tau = side * (tau0 + ((tauMax - tau0) * i) / 200);
            const s = T_SCALE * Math.sinh(tau);
            const px = X(s), py = Y((sign * lead) / s);
            first ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
            first = false;
          }
          ctx.stroke();
        }
      }
      ctx.setLineDash([]);

      // The exact offsets: bright up to now, faint beyond.
      ctx.lineWidth = 1.6;
      for (let k = 0; k < N; k++) {
        ctx.strokeStyle = colors.wave[k];
        for (const past of [true, false]) {
          ctx.beginPath();
          let prev = null;
          for (const p of offsetCurve) {
            if ((p.t <= t) !== past || p.a[k] < 0.35) { prev = null; continue; }
            const px = X(p.t), py = Y(p.d[k]);
            prev ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
            prev = p;
          }
          ctx.globalAlpha = fade * (past ? 0.95 : 0.3);
          ctx.stroke();
        }
      }

      // Now.
      ctx.globalAlpha = fade * 0.6;
      ctx.strokeStyle = colors.ink;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(Math.round(X(t)) + 0.5, top);
      ctx.lineTo(Math.round(X(t)) + 0.5, bottom - 14);
      ctx.stroke();

      ctx.globalAlpha = fade;
      ctx.fillStyle = colors.muted;
      ctx.textBaseline = 'top';
      ctx.fillText('offset from incoming line', padX + 2, top + 2);
      ctx.textBaseline = 'bottom';
      ctx.textAlign = 'center';
      for (const s of [-1000, -100, -10, 0, 10, 100, 1000]) {
        const px = X(s);
        ctx.fillRect(Math.round(px), bottom - 14, 1, 3);
        ctx.fillText(s < 0 ? `−${-s}` : String(s), Math.min(W - padX - 12, Math.max(padX + 12, px)), bottom);
      }
      ctx.textAlign = 'left';
    }

    // ---------------------------------------------------------- animation

    function frame(nowMs) {
      const dt = Math.min(0.1, Math.max(0, (nowMs - lastT) / 1000));
      lastT = nowMs;

      if (playing) {
        if (phase === 'run') {
          advance(dt * SPEED);
          if (st.sim.t >= T_END - 1e-9) { phase = 'hold'; phaseT = nowMs; }
        } else if (phase === 'hold' && nowMs - phaseT > HOLD_MS) {
          phase = 'out';
          fadeTarget = 0;
        }
      }
      fade += (fadeTarget - fade) * (1 - Math.exp(-dt * 9));
      if (phase === 'out' && fade < 0.02) { reset(); fade = 0; fadeTarget = 1; }

      draw();

      const settling = Math.abs(fade - fadeTarget) > 0.005;
      if (visible && !document.hidden && (playing || settling)) requestAnimationFrame(frame);
      else running = false;
    }

    function kick() {
      if (running || !visible || document.hidden) return;
      running = true;
      lastT = performance.now();
      requestAnimationFrame(frame);
    }

    // The still frame: the end of the run, with the collisions in view.
    function showStill() {
      reset();
      stepTo(st, T_END);
      phase = 'hold';
    }

    function setPlaying(p) {
      playing = p;
      playBtn.setAttribute('aria-pressed', String(p));
      playBtn.setAttribute('aria-label', p ? 'Pause animation' : 'Play animation');
      if (p && phase === 'hold') phaseT = performance.now();
      kick();
    }

    playBtn.addEventListener('click', () => setPlaying(!playing));
    resetBtn.addEventListener('click', () => {
      fade = 1; fadeTarget = 1;
      if (playing) reset(); else showStill();
      draw();
      kick();
    });

    document.addEventListener('themechange', () => { readColors(); draw(); });
    document.addEventListener('visibilitychange', kick);

    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        visible = entries[0].isIntersecting;
        kick();
      }).observe(canvas);
    }
    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas.parentElement);
    else window.addEventListener('resize', resize);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);

    readColors();
    if (playing) reset(); else showStill();
    setPlaying(playing);
    resize();
  }

  // Fig. 4: three waves, in a frame moving with the middle one. Their incoming
  // lines cross at t = −25, 0 and +25.
  {
    const C = [1.5, 0.9, 0.3], V = C[1], T_CROSS = 25;
    const A = [(V - C[0]) * -T_CROSS, 0, (V - C[2]) * T_CROSS];
    solitonFigure({
      canvas: 'solitons', play: 'sol-play', reset: 'sol-reset', tOut: 't-value',
      C, A, V, time: [-45, 45], depth: 75, xi: [-16, 46], uMax: 3.1,
      colors: [0, 1, 2], strip: 'poles', start: poleDynamics(C, A),
    });
  }

  // Fig. 5: two waves, in closed form, in a frame moving at their mean speed.
  // Their incoming lines cross at t = 0.
  {
    const C = [1.0, 0.4], A = [0, 0];
    const pair = twoSolitons(C, A);
    solitonFigure({
      canvas: 'solitons2', play: 'sol2-play', reset: 'sol2-reset', tOut: 't2-value',
      C, A, V: (C[0] + C[1]) / 2, time: [-50, 50], depth: 80, xi: [-18, 18], uMax: 2.1,
      colors: [0, 2], strip: 'offset', offsetRange: 2.6, start: pair.start, at: pair.at,
    });
  }
})();
