/*
 * Fig. 1: a genus-2 surface with two local operators, cut into pairs of pants.
 *
 * Line art in the style of a TikZ figure. The surface is cut along vertical
 * slices: through the centre of each hole (two circles each, one round the top
 * band and one round the bottom band) and through the waist (one circle).
 * That is 3g − 3 + n = 5 curves for g = 2, n = 2. Each operator 𝒪 sits on a
 * small disc in an end piece, which turns the end pieces from annuli into
 * pairs of pants, so the surface falls into 2g − 2 + n = 4 pairs of pants:
 *
 *   P1  left end    : two circles at the left slice, ∂D_x
 *   P2  left middle : two circles at the left slice, the waist
 *   P3  right middle: the waist, two circles at the right slice
 *   P4  right end   : two circles at the right slice, ∂D_y
 *
 * Every piece is a vertical strip of the drawing, so the pieces slide apart
 * sideways. Cut curves are ellipses with the hidden half dashed; seen from
 * slightly to the left, each cut's right-hand piece shows its open end in full.
 */
(() => {
  const svg = document.getElementById('pants');
  if (!svg) return;
  const slider = document.getElementById('pants-split');
  const playBtn = document.getElementById('pants-play');
  const resetBtn = document.getElementById('pants-reset');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const NS = 'http://www.w3.org/2000/svg';

  // ----------------------------------------------------------- geometry

  const CY = 260;
  const HOLES = [340, 620];
  const WAIST = 480;
  const LEFT = 180, RIGHT = 780;     // the surface's ends
  const HW = 76, FW = 56;            // half-widths of each hole's smile and frown
  const VIEW = [100, 80, 760, 350];  // viewBox

  function cubic(p0, p1, p2, p3, n = 40) {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, s = 1 - t;
      out.push([
        s * s * s * p0[0] + 3 * s * s * t * p1[0] + 3 * s * t * t * p2[0] + t * t * t * p3[0],
        s * s * s * p0[1] + 3 * s * s * t * p1[1] + 3 * s * t * t * p2[1] + t * t * t * p3[1],
      ]);
    }
    return out;
  }
  const join = (...parts) => parts.reduce((a, p) => a.concat(a.length ? p.slice(1) : p), []);
  const mirror = (poly) => poly.map(([x, y]) => [x, 2 * CY - y]);

  // y on an x-monotone polyline.
  function yAt(poly, x) {
    for (let i = 1; i < poly.length; i++) {
      const [x0, y0] = poly[i - 1], [x1, y1] = poly[i];
      if (x >= Math.min(x0, x1) && x <= Math.max(x0, x1)) {
        return x1 === x0 ? y0 : y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
      }
    }
    return NaN;
  }
  // The part of an x-monotone polyline between x0 and x1, or null if they don't overlap.
  function range(poly, x0, x1) {
    const a = Math.max(x0, poly[0][0]), b = Math.min(x1, poly[poly.length - 1][0]);
    if (a >= b) return null;
    const out = [[a, yAt(poly, a)]];
    for (const p of poly) if (p[0] > a && p[0] < b) out.push(p);
    out.push([b, yAt(poly, b)]);
    return out;
  }

  // Outer silhouette: two lobes with a waist between them.
  const top = join(
    cubic([LEFT, CY], [LEFT, 198], [252, 150], [340, 150]),
    cubic([340, 150], [405, 150], [435, 172], [WAIST, 172]),
    cubic([WAIST, 172], [525, 172], [555, 150], [620, 150]),
    cubic([620, 150], [708, 150], [RIGHT, 198], [RIGHT, CY]),
  );
  const bottom = mirror(top);

  // Each hole: a smile (lower) and a frown (upper) whose ends sit on the smile.
  const smile = HOLES.map((c) => cubic([c - HW, CY], [c - 36, CY + 36], [c + 36, CY + 36], [c + HW, CY]));
  const frown = HOLES.map((c, i) => {
    const yl = yAt(smile[i], c - FW), yr = yAt(smile[i], c + FW);
    return cubic([c - FW, yl], [c - 26, 234], [c + 26, 234], [c + FW, yr]);
  });

  // Cut curves: vertical slices, drawn as thin ellipses with the right half visible.
  const slice = (x, y0, y1, rx = 12) => ({ cx: x, cy: (y0 + y1) / 2, rx, ry: (y1 - y0) / 2 });
  const CUTS = {};
  HOLES.forEach((c, i) => {
    CUTS[`top${i}`] = slice(c, yAt(top, c), yAt(frown[i], c));        // round the band above the hole
    CUTS[`bot${i}`] = slice(c, yAt(smile[i], c), yAt(bottom, c));     // round the band below it
  });
  CUTS.waist = slice(WAIST, yAt(top, WAIST), yAt(bottom, WAIST), 16);
  const DISCS = {
    // Label offsets from the disc centre: on the surface, and once the disc has moved off.
    x: { cx: 240, cy: 204, rx: 20, ry: 10.5, name: 'x', label: [[24, -14], [24, -14]] },
    y: { cx: 720, cy: 316, rx: 20, ry: 10.5, name: 'y', label: [[24, -14], [0, 36]] },
  };

  const PIECES = [
    { x: [LEFT, HOLES[0]], cuts: ['top0', 'bot0'], disc: 'x', move: -66 },
    { x: [HOLES[0], WAIST], cuts: ['top0', 'bot0', 'waist'], move: -22 },
    { x: [WAIST, HOLES[1]], cuts: ['waist', 'top1', 'bot1'], move: 22 },
    { x: [HOLES[1], RIGHT], cuts: ['top1', 'bot1'], disc: 'y', move: 66 },
  ];
  const DISC_MOVE = { x: [-92, -70], y: [92, 56] };   // includes the move of the piece it leaves

  // ------------------------------------------------------------- drawing

  const el = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };
  const f = (v) => v.toFixed(1);
  const pathOf = (poly) => 'M' + poly.map(([x, y]) => `${f(x)},${f(y)}`).join('L');

  const halves = ({ cx, cy, rx, ry }) => ({
    front: `M${f(cx)},${f(cy - ry)}A${rx},${f(ry)} 0 0 1 ${f(cx)},${f(cy + ry)}`,
    back: `M${f(cx)},${f(cy + ry)}A${rx},${f(ry)} 0 0 1 ${f(cx)},${f(cy - ry)}`,
  });
  const ellipse = (d) => `M${f(d.cx - d.rx)},${f(d.cy)}a${d.rx},${f(d.ry)} 0 1 0 ${2 * d.rx},0a${d.rx},${f(d.ry)} 0 1 0 ${-2 * d.rx},0`;

  svg.setAttribute('viewBox', VIEW.join(' '));
  svg.innerHTML = '';
  const defs = el('defs', {}, svg);

  // The surface's shading: silhouette minus the hole openings.
  const lens = HOLES.map((c, i) => pathOf(frown[i].concat(range(smile[i], c - FW, c + FW).reverse())) + 'Z');
  el('path', { id: 'pants-fill', d: pathOf(top.concat(bottom.slice().reverse())) + 'Z' + lens.join(''), 'fill-rule': 'evenodd' }, defs);

  const drawn = [];      // cut curves to animate
  const opens = [];      // shading inside each cut curve, shown once pieces part
  const groups = [];

  PIECES.forEach((p, i) => {
    const [x0, x1] = p.x;
    const g = el('g', { class: 'pants-piece' }, svg);
    const clip = el('clipPath', { id: `pants-clip-${i}` }, defs);
    el('rect', { x: x0, y: VIEW[1], width: x1 - x0, height: VIEW[3] }, clip);
    el('use', { href: '#pants-fill', class: 'pants-fill', 'clip-path': `url(#pants-clip-${i})` }, g);

    // Open ends, seen from slightly to the left. A cut on this piece's left faces
    // the viewer: you look into the tube. A cut on its right faces away: you see
    // the outside of the tube, so the ellipse is filled with surface.
    for (const key of p.cuts) {
      const c = CUTS[key];
      const facing = c.cx === x0;
      opens.push(el('path', facing
        ? { d: ellipse(c), class: 'pants-hole' }
        : { d: `M${f(c.cx)},${f(c.cy - c.ry)}A${c.rx},${f(c.ry)} 0 0 1 ${f(c.cx)},${f(c.cy + c.ry)}Z`, class: 'pants-fill' }, g));
    }
    if (p.disc) opens.push(el('path', { d: ellipse(DISCS[p.disc]), class: 'pants-hole' }, g));

    for (const curve of [top, bottom, ...smile, ...frown]) {
      const part = range(curve, x0, x1);
      if (part) el('path', { d: pathOf(part), class: 'pants-line' }, g);
    }
    for (const key of p.cuts) {
      const c = CUTS[key];
      const h = halves(c);
      const cut = {
        front: el('path', { d: h.front, class: 'pants-cut', pathLength: 100 }, g),
        back: el('path', { d: h.back, class: 'pants-cut is-dashed' }, g),
      };
      // Only an end that faces the viewer shows its far half once separated.
      if (c.cx === x0) cut.backSolid = el('path', { d: h.back, class: 'pants-cut', pathLength: 100 }, g);
      drawn.push(cut);
    }
    if (p.disc) {
      drawn.push({ ring: el('path', { d: ellipse(DISCS[p.disc]), class: 'pants-disc-edge', pathLength: 100 }, g) });
    }
    groups.push({ g, move: p.move });
  });

  // The two operator discs, each with its marked point and label.
  const discGroups = Object.values(DISCS).map((d) => {
    const g = el('g', { class: 'pants-disc' }, svg);
    const face = el('path', { d: ellipse(d), class: 'pants-disc-face' }, g);
    el('circle', { cx: d.cx, cy: d.cy, r: 3.4, class: 'pants-dot' }, g);
    const label = el('text', { class: 'pants-label', 'text-anchor': 'middle' }, g);
    el('tspan', {}, label).textContent = '𝒪';
    el('tspan', { class: 'pants-label-sub' }, label).textContent = d.name;
    return { g, face, label, d, move: DISC_MOVE[d.name] };
  });

  // ------------------------------------------------------------- state

  const CYCLE = 15;
  const ease = (x) => x * x * (3 - 2 * x);
  const clamp01 = (x) => Math.min(1, Math.max(0, x));
  function timeline(s) {
    const t = s % CYCLE;
    if (t < 2.2) return 0;
    if (t < 6.2) return ease((t - 2.2) / 4);
    if (t < 10.2) return 1;
    if (t < 13.2) return 1 - ease((t - 10.2) / 3);
    return 0;
  }

  let playing = !reduceMotion.matches;
  let progress = playing ? 0 : 1;
  let clock = 0;
  let visible = true, running = false, lastT = 0;

  function render() {
    const rings = ease(clamp01(progress / 0.25));
    const split = ease(clamp01((progress - 0.3) / 0.7));

    // Cut curves draw on. Hidden halves are dashed; on ends that face the
    // viewer they turn solid as the pieces part.
    const off = String(100 * (1 - rings));
    for (const c of drawn) {
      if (c.ring) { c.ring.style.strokeDashoffset = off; continue; }
      c.front.style.strokeDashoffset = off;
      if (c.backSolid) {
        c.backSolid.style.strokeDashoffset = off;
        c.backSolid.style.opacity = split;
        c.back.style.opacity = rings * (1 - split);
      } else {
        c.back.style.opacity = rings;
      }
    }
    for (const o of opens) o.style.opacity = split;
    for (const { g, move } of groups) g.setAttribute('transform', `translate(${f(move * split)} 0)`);
    for (const { g, face, label, d, move } of discGroups) {
      g.setAttribute('transform', `translate(${f(move[0] * split)} ${f(move[1] * split)})`);
      face.style.opacity = rings;
      const [[lx0, ly0], [lx1, ly1]] = d.label;
      label.setAttribute('x', f(d.cx + lx0 + (lx1 - lx0) * split));
      label.setAttribute('y', f(d.cy + ly0 + (ly1 - ly0) * split));
    }
  }

  // Keep strokes and labels the same on-screen size at any width.
  function resize() {
    const w = svg.getBoundingClientRect().width;
    if (!w) return;
    svg.style.setProperty('--u', String(VIEW[2] / w));
    render();
  }

  function frame(now) {
    const dt = Math.min(0.1, Math.max(0, (now - lastT) / 1000));
    lastT = now;
    if (playing) {
      clock += dt;
      progress = timeline(clock);
      if (Math.abs(Number(slider.value) - progress) > 0.002) slider.value = progress.toFixed(3);
    }
    render();
    if (visible && !document.hidden && playing) requestAnimationFrame(frame);
    else running = false;
  }

  function kick() {
    if (running || !visible || document.hidden) return;
    running = true;
    lastT = performance.now();
    requestAnimationFrame(frame);
  }

  function setPlaying(p) {
    playing = p;
    playBtn.setAttribute('aria-pressed', String(p));
    playBtn.setAttribute('aria-label', p ? 'Pause animation' : 'Play animation');
    if (p) clock = progress >= 0.999 ? 6.2 : progress <= 0.001 ? 0 : 2.2 + 4 * progress;
    kick();
  }

  slider.addEventListener('input', () => {
    if (playing) setPlaying(false);
    progress = Number(slider.value);
    render();
  });
  playBtn.addEventListener('click', () => setPlaying(!playing));
  resetBtn.addEventListener('click', () => {
    clock = 0;
    progress = playing ? 0 : 1;
    slider.value = progress;
    render();
    kick();
  });

  document.addEventListener('visibilitychange', kick);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      kick();
    }).observe(svg);
  }
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(svg);
  else window.addEventListener('resize', resize);

  slider.value = progress;
  setPlaying(playing);
  resize();
})();
