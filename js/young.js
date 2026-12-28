/*
 * Fig. 3: Jack–Plancherel growth of a Young diagram.
 *
 * λ is stored as row lengths (non-increasing). Boxes have width α and height 1
 * and are drawn in Russian convention, (x, y) ↦ (u, v) = (x − y, x + y).
 *
 * The profile's minima are the anisotropic contents of the addable corners,
 *     x_k = α·λ_i − i,
 * and its maxima sit at the removable corners, y_k = α·λ_i − (i + 1).
 * The next box goes to corner k with Kerov's transition probability
 *     μ_k = ∏_i (x_k − y_i) / ∏_{j≠k} (x_k − x_j),
 * so the diagram at time n is distributed by the Jack–Plancherel measure.
 * After rescaling by 1/√(αn) it approaches the Vershik–Kerov curve Ω, and its
 * transition measure approaches the transition measure of Ω: the semicircle law
 * √(4 − u²)/2π on [−2, 2]. The strip underneath draws μ as a histogram, each
 * corner's mass spread between the neighbouring maxima y_{k−1}, y_k.
 */
(() => {
  const canvas = document.getElementById('young');
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');

  const alphaInput = document.getElementById('alpha');
  const alphaOut = document.getElementById('alpha-value');
  const nOut = document.getElementById('n-value');
  const playBtn = document.getElementById('fig-play');
  const resetBtn = document.getElementById('fig-reset');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const N_MAX = 3200;     // size at which the diagram rests, then restarts
  const N_STATIC = 1800;  // size of the still figure when motion is off
  const HOLD_MS = 6000;
  const FLASH_MS = 900;

  // Visible window, in rescaled coordinates. The strip below v = 0 holds the stems.
  const U = 2.6, V_TOP = 2.25, STRIP = 1.05;   // the profile stays below v ≈ 2.1
  const DENS_TOP = 0.5;      // density at the top of the strip (the semicircle peaks at 1/π)

  let alpha = 1;
  let lam = [];
  let n = 0;
  let corners = { x: [], y: [], row: [], w: [] };
  let recent = [];
  let carry = 0;
  let scale = 1;
  let fade = 1, fadeTarget = 1;
  let phase = 'grow';     // grow | hold | out
  let phaseT = 0;
  let playing = !reduceMotion.matches;
  let visible = true;
  let running = false;
  let lastT = 0;
  let shownN = -1;
  let colors = {};
  let W = 0, H = 0, dpr = 1;

  // ------------------------------------------------------------- model

  function computeCorners() {
    const x = [], row = [], y = [];
    const L = lam.length;
    for (let i = 0; i <= L; i++) {
      const r = i < L ? lam[i] : 0;
      if (i === 0 || r < lam[i - 1]) { x.push(alpha * r - i); row.push(i); }
      if (i < L && (i === L - 1 || lam[i + 1] < r)) y.push(alpha * r - (i + 1));
    }
    // Pair each factor (x_k − y_i) with a (x_k − x_j) so the running product stays O(1).
    const m = x.length, w = new Array(m);
    let total = 0;
    for (let k = 0; k < m; k++) {
      let p = 1, yi = 0;
      for (let j = 0; j < m; j++) {
        if (j === k) continue;
        p *= (x[k] - y[yi++]) / (x[k] - x[j]);
      }
      w[k] = p > 0 ? p : 0;
      total += w[k];
    }
    for (let k = 0; k < m; k++) w[k] /= total;
    corners = { x, y, row, w };
  }

  function addBox(t) {
    const w = corners.w;
    let r = Math.random(), k = 0;
    while (k < w.length - 1 && r >= w[k]) { r -= w[k]; k++; }
    const i = corners.row[k];
    if (i < lam.length) lam[i]++; else lam.push(1);
    n++;
    if (t !== null) recent.push({ i, j: lam[i] - 1, t });
    computeCorners();
  }

  function reset() {
    lam = []; n = 0; carry = 0; recent = [];
    computeCorners();
    scale = targetScale();
    phase = 'grow';
  }

  function growInstant(count) {
    while (n < count) addBox(null);
    scale = targetScale();
  }

  function targetScale() {
    // 1/√(αn) is the scaling for the limit shape; for very small n with extreme α,
    // also keep the whole diagram inside the window.
    let reach = 1;
    for (let i = 0; i < lam.length; i++) reach = Math.max(reach, alpha * lam[i] + i + 1);
    return Math.min(1 / Math.sqrt(alpha * Math.max(n, 1)), (V_TOP - 0.1) / reach);
  }

  // ----------------------------------------------------------- drawing

  function readColors() {
    const cs = getComputedStyle(document.documentElement);
    const get = (name) => cs.getPropertyValue(name).trim();
    colors = {
      accent: get('--accent'), accent2: get('--accent-2'), ink: get('--ink'),
      muted: get('--muted'), faint: get('--faint'),
    };
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, Math.round(r.width));
    H = Math.max(1, Math.round(r.height));
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    draw(performance.now());
  }

  function omega(u) {
    return Math.abs(u) < 2
      ? (2 / Math.PI) * (u * Math.asin(u / 2) + Math.sqrt(4 - u * u))
      : Math.abs(u);
  }

  function draw(t) {
    if (!W || !H) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const pad = 14;
    const k = Math.min((W - 2 * pad) / (2 * U), (H - 2 * pad) / (V_TOP + STRIP));
    const ox = W / 2;
    const oy = (H - (V_TOP + STRIP) * k) / 2 + V_TOP * k;
    const s = scale * k;
    const px = (x, y) => ox + (x - y) * s;
    const py = (x, y) => oy - (x + y) * s;
    const L = lam.length;
    const side = Math.min(alpha, 1) * s * Math.SQRT2;   // shorter box side, in px

    // Axes v = |u| and the baseline of the strip.
    ctx.lineWidth = 1;
    ctx.strokeStyle = colors.faint;
    ctx.beginPath();
    ctx.moveTo(ox - V_TOP * k, oy - V_TOP * k);
    ctx.lineTo(ox, oy);
    ctx.lineTo(ox + V_TOP * k, oy - V_TOP * k);
    const base = oy + (STRIP - 0.14) * k;
    ctx.moveTo(ox - 2.4 * k, base);
    ctx.lineTo(ox + 2.4 * k, base);
    ctx.stroke();

    // Ticks at u = −2, 0, 2.
    ctx.fillStyle = colors.muted;
    ctx.font = '10px "IBM Plex Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const u of [-2, 0, 2]) {
      ctx.fillRect(Math.round(ox + u * k), base, 1, 4);
      ctx.fillText(u < 0 ? '−2' : String(u), ox + u * k, base + 6);
    }

    // Vershik–Kerov–Logan–Shepp limit shape.
    ctx.save();
    ctx.setLineDash([4, 5]);
    ctx.strokeStyle = colors.accent2;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    for (let q = 0; q <= 200; q++) {
      const u = -2 + (4 * q) / 200;
      const X = ox + u * k, Y = oy - omega(u) * k;
      q ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
    }
    ctx.stroke();

    // Faint names for the two limits, in the colour of their dashed curves.
    ctx.setLineDash([]);
    ctx.fillStyle = colors.accent2;
    ctx.globalAlpha = 0.8;
    ctx.font = '10px "IBM Plex Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const shapeName = 'Vershik–Kerov–Logan–Shepp limit shape';
    const vName = 1.95;                    // above Ω, which is 4/π ≈ 1.27 at u = 0
    if (ctx.measureText(shapeName).width < 3 * k) {    // Ω < 1.7 for |u| < 1.5
      ctx.fillText(shapeName, ox, oy - vName * k);
    } else {
      ctx.fillText('Vershik–Kerov–Logan–Shepp', ox, oy - vName * k - 6);
      ctx.fillText('limit shape', ox, oy - vName * k + 7);
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Wigner semicircle law', ox - 2.5 * k, oy + 0.14 * k);
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = fade;
    ctx.beginPath();
    ctx.rect(0, oy - V_TOP * k, W, H);     // keep the profile's tails inside the window
    ctx.clip();

    if (L) {
      // Filled diagram, then its outer profile.
      ctx.beginPath();
      ctx.moveTo(px(0, 0), py(0, 0));
      ctx.lineTo(px(0, L), py(0, L));
      for (let i = L - 1; i >= 0; i--) {
        const x = alpha * lam[i];
        ctx.lineTo(px(x, i + 1), py(x, i + 1));
        ctx.lineTo(px(x, i), py(x, i));
      }
      ctx.closePath();
      ctx.fillStyle = colors.accent;
      ctx.globalAlpha = fade * 0.14;
      ctx.fill();

      // Interior grid, fading out as boxes get small.
      const gridAlpha = Math.max(0, Math.min(1, (side - 3) / 10)) * 0.5;
      if (gridAlpha > 0.01) {
        ctx.beginPath();
        for (let i = 1; i < L; i++) {
          ctx.moveTo(px(0, i), py(0, i));
          ctx.lineTo(px(alpha * lam[i], i), py(alpha * lam[i], i));
        }
        let h = L;
        for (let j = 1; j < lam[0]; j++) {
          while (h > 0 && lam[h - 1] <= j) h--;
          ctx.moveTo(px(alpha * j, 0), py(alpha * j, 0));
          ctx.lineTo(px(alpha * j, h), py(alpha * j, h));
        }
        ctx.strokeStyle = colors.accent;
        ctx.globalAlpha = fade * gridAlpha;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Newly added boxes flash briefly.
      ctx.fillStyle = colors.accent;
      for (const b of recent) {
        const age = (t - b.t) / FLASH_MS;
        if (age < 0 || age >= 1) continue;
        const x0 = alpha * b.j, x1 = x0 + alpha, y0 = b.i, y1 = b.i + 1;
        ctx.globalAlpha = fade * 0.85 * (1 - age) * (1 - age);
        ctx.beginPath();
        ctx.moveTo(px(x0, y0), py(x0, y0));
        ctx.lineTo(px(x1, y0), py(x1, y0));
        ctx.lineTo(px(x1, y1), py(x1, y1));
        ctx.lineTo(px(x0, y1), py(x0, y1));
        ctx.closePath();
        ctx.fill();
      }

      ctx.beginPath();
      ctx.moveTo(px(0, L + 40), py(0, L + 40));
      ctx.lineTo(px(0, L), py(0, L));
      for (let i = L - 1; i >= 0; i--) {
        const x = alpha * lam[i];
        ctx.lineTo(px(x, i + 1), py(x, i + 1));
        ctx.lineTo(px(x, i), py(x, i));
      }
      ctx.lineTo(px(alpha * lam[0] + 40, 0), py(alpha * lam[0] + 40, 0));
      ctx.strokeStyle = colors.accent;
      ctx.globalAlpha = fade;
      ctx.lineWidth = 1.5;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }

    // Addable corners on the profile, with ticks at their contents underneath.
    const { x: cx, y: cy, row, w } = corners;
    const m = cx.length;
    const r = Math.max(1.1, Math.min(2.6, side * 0.35));
    ctx.fillStyle = colors.ink;
    for (let q = 0; q < m; q++) {
      const i = row[q];
      const xr = i < L ? alpha * lam[i] : 0;
      const U0 = ox + cx[q] * s;
      ctx.globalAlpha = fade * 0.9;
      ctx.beginPath();
      ctx.arc(U0, py(xr, i), r, 0, 2 * Math.PI);
      ctx.fill();
      ctx.globalAlpha = fade * 0.7;
      ctx.fillRect(Math.round(U0), base, 1, 4);
    }

    // The transition measure as a histogram: each corner's probability spread
    // over its valley, between the neighbouring peaks of the profile. The bars
    // tile the line and their total area is 1. (Corners are stored right to left.)
    const hScale = ((STRIP - 0.26) * k) / DENS_TOP;        // px per unit of density
    const hist = new Path2D();
    for (let q = m - 1; q >= 0; q--) {
      // The two outermost valleys are unbounded; give them the width of their
      // neighbours (near the edge, corners are spread on the n^(-1/3) scale).
      const lo = q < cy.length ? cy[q] : (m > 2 ? 2 * cy[m - 2] - cy[m - 3] : cx[q] - 1);
      const hi = q > 0 ? cy[q - 1] : (m > 2 ? 2 * cy[0] - cy[1] : cx[0] + 1);
      const d = Math.min(DENS_TOP, w[q] / ((hi - lo) * scale));
      const X0 = ox + lo * s, X1 = ox + hi * s, Y = base - d * hScale;
      if (q === m - 1) hist.moveTo(X0, base);
      hist.lineTo(X0, Y);
      hist.lineTo(X1, Y);
      if (q === 0) hist.lineTo(X1, base);
    }
    ctx.globalAlpha = fade * 0.16;
    ctx.fillStyle = colors.accent;
    ctx.fill(hist);
    ctx.globalAlpha = fade;
    ctx.strokeStyle = colors.accent;
    ctx.lineWidth = 1.25;
    ctx.lineJoin = 'miter';
    ctx.stroke(hist);
    ctx.restore();

    // Its limit: the semicircle law √(4 − u²)/2π, the transition measure of Ω.
    ctx.save();
    ctx.setLineDash([4, 5]);
    ctx.strokeStyle = colors.accent2;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    for (let q = 0; q <= 120; q++) {
      const u = -2 + (4 * q) / 120;
      const X = ox + u * k, Y = base - (Math.sqrt(Math.max(0, 4 - u * u)) / (2 * Math.PI)) * hScale;
      q ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
    }
    ctx.stroke();
    ctx.restore();
  }

  // ---------------------------------------------------------- animation

  function step(t, dt) {
    if (phase === 'grow') {
      carry += dt * (4 + n / 4.5);
      while (carry >= 1 && n < N_MAX) { addBox(t); carry -= 1; }
      if (n >= N_MAX) { phase = 'hold'; phaseT = t; carry = 0; }
    } else if (phase === 'hold' && t - phaseT > HOLD_MS) {
      phase = 'out';
      fadeTarget = 0;
    }
  }

  function frame(t) {
    const dt = Math.min(0.1, Math.max(0, (t - lastT) / 1000));
    lastT = t;
    if (playing) step(t, dt);

    fade += (fadeTarget - fade) * (1 - Math.exp(-dt * 9));
    if (phase === 'out' && fade < 0.02) { reset(); fade = 0; fadeTarget = 1; }

    const target = targetScale();
    scale += (target - scale) * (1 - Math.exp(-dt * 7));
    while (recent.length && t - recent[0].t > FLASH_MS) recent.shift();

    draw(t);
    if (n !== shownN) { nOut.textContent = n.toLocaleString('en-AU'); shownN = n; }

    const settling = Math.abs(scale - target) > 1e-4 * target
      || recent.length > 0 || Math.abs(fade - fadeTarget) > 0.005;
    if (visible && !document.hidden && (playing || settling)) {
      requestAnimationFrame(frame);
    } else {
      running = false;
    }
  }

  function kick() {
    if (running || !visible || document.hidden) return;
    running = true;
    lastT = performance.now();
    requestAnimationFrame(frame);
  }

  function restart() {
    reset();
    fade = 1; fadeTarget = 1;
    if (!playing) growInstant(N_STATIC);
    draw(performance.now());
    nOut.textContent = n.toLocaleString('en-AU'); shownN = n;
    kick();
  }

  function setPlaying(p) {
    playing = p;
    playBtn.setAttribute('aria-pressed', String(p));
    playBtn.setAttribute('aria-label', p ? 'Pause animation' : 'Play animation');
    if (p && phase === 'hold') phaseT = performance.now();
    kick();
  }

  // ------------------------------------------------------------- wiring

  alphaInput.addEventListener('input', () => {
    alpha = Math.pow(2, parseFloat(alphaInput.value));
    alphaOut.textContent = alpha.toFixed(2);
    restart();
  });
  resetBtn.addEventListener('click', restart);
  playBtn.addEventListener('click', () => setPlaying(!playing));

  document.addEventListener('themechange', () => { readColors(); draw(performance.now()); });
  document.addEventListener('visibilitychange', kick);

  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      kick();
    }).observe(canvas);
  }
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas.parentElement);
  else window.addEventListener('resize', resize);

  // Web fonts change tick-label metrics; redraw once they're in.
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => draw(performance.now()));

  readColors();
  computeCorners();
  setPlaying(playing);
  if (!playing) growInstant(N_STATIC);
  resize();
  kick();
})();
