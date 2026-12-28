/*
 * Fig. 2: the Littlewood–Richardson rule.
 *
 *     s_μ · s_ν = Σ_λ c^λ_{μν} s_λ
 *
 * c^λ_{μν} counts LR tableaux: fillings of the skew shape λ/μ with ν_1 ones,
 * ν_2 twos, …, rows weakly increasing, columns strictly increasing, whose
 * reading word (rows top to bottom, each read right to left) is a lattice
 * word: every prefix has at least as many i's as (i+1)'s.
 *
 * Under each tableau, the letters read so far are stacked into a diagram (i's in
 * row i), which grows through partitions to ν exactly when the word is lattice.
 */
(() => {
  // core:start — pure functions, no DOM.
  const size = (p) => p.reduce((a, b) => a + b, 0);

  function partitions(n, max = n) {
    if (n === 0) return [[]];
    const out = [];
    for (let k = Math.min(n, max); k >= 1; k--) {
      for (const rest of partitions(n - k, k)) out.push([k, ...rest]);
    }
    return out;
  }

  const contains = (lam, mu) => mu.length <= lam.length && mu.every((m, i) => m <= lam[i]);

  // All LR tableaux of shape λ/μ and content ν. Cells are filled in reading
  // order, so the lattice condition can be checked one letter at a time.
  function lrTableaux(lam, mu, nu) {
    const cells = [];
    for (let r = 0; r < lam.length; r++) {
      for (let c = lam[r] - 1; c >= (mu[r] || 0); c--) cells.push([r, c]);
    }
    const T = lam.map((len) => new Array(len).fill(0));
    const count = new Array(nu.length + 2).fill(0);
    const tableaux = [];
    (function fill(k) {
      if (k === cells.length) { tableaux.push(T.map((row) => row.slice())); return; }
      const [r, c] = cells[k];
      let lo = 1, hi = nu.length;
      if (c + 1 < lam[r]) hi = Math.min(hi, T[r][c + 1]);          // rows weakly increase
      if (r > 0 && c >= (mu[r - 1] || 0)) lo = T[r - 1][c] + 1;     // columns strictly increase
      for (let v = lo; v <= hi; v++) {
        if (count[v] >= nu[v - 1]) continue;                         // content ν
        if (v > 1 && count[v] >= count[v - 1]) continue;             // lattice word
        count[v]++; T[r][c] = v;
        fill(k + 1);
        count[v]--; T[r][c] = 0;
      }
    })(0);
    return { cells, tableaux };
  }

  function product(mu, nu) {
    const terms = [];
    for (const lam of partitions(size(mu) + size(nu))) {
      if (!contains(lam, mu)) continue;
      const { cells, tableaux } = lrTableaux(lam, mu, nu);
      if (tableaux.length) terms.push({ lam, cells, tableaux, c: tableaux.length });
    }
    return terms;
  }
  // core:end

  const root = document.getElementById('lr');
  if (!root) return;
  const muSel = document.getElementById('lr-mu');
  const nuSel = document.getElementById('lr-nu');
  const termsEl = document.getElementById('lr-terms');
  const detailEl = document.getElementById('lr-detail');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const STEP_MS = 650;
  const name = (p) => p.join('');
  const tuple = (p) => `(${p.join(',')})`;
  const sub = (p) => `<sub>${name(p)}</sub>`;

  // μ up to size 6 and ν up to size 4: this reaches (321, 211, 4321), with three
  // tableaux. Over all these pairs there are at most 18 terms and c ≤ 3.
  const options = (maxSize) => Array.from({ length: maxSize }, (_, i) => i + 1)
    .map((n) => `<optgroup label="size ${n}">`
      + partitions(n).map((p) => `<option value="${name(p)}">${tuple(p)}</option>`).join('')
      + '</optgroup>')
    .join('');
  muSel.innerHTML = options(6);
  nuSel.innerHTML = options(4);
  muSel.value = '21';
  nuSel.value = '21';

  let terms = [];
  let current = null;
  let step = 0;
  let timer = null;
  let visible = true;

  // ------------------------------------------------------------ rendering

  function miniDiagram(lam, cell) {
    const w = lam[0] * cell, h = lam.length * cell;
    let rects = '';
    lam.forEach((len, r) => {
      for (let c = 0; c < len; c++) rects += `<rect x="${c * cell}" y="${r * cell}" width="${cell}" height="${cell}"/>`;
    });
    return `<svg class="lr-mini" viewBox="-0.5 -0.5 ${w + 1} ${h + 1}" width="${w + 1}" height="${h + 1}" aria-hidden="true">${rects}</svg>`;
  }

  function renderTerms() {
    const mu = muSel.value.split('').map(Number);
    const nu = nuSel.value.split('').map(Number);
    terms = product(mu, nu);
    const n = size(mu) + size(nu);
    const cell = n >= 7 ? 5 : n >= 5 ? 6 : 7;
    let html = `<span class="lr-lhs">s${sub(mu)} · s${sub(nu)} =</span>`;
    terms.forEach((t, i) => {
      if (i) html += '<span class="lr-plus" aria-hidden="true">+</span>';
      html += `<button type="button" class="lr-term" data-i="${i}" aria-pressed="false"
        aria-label="s${tuple(t.lam)}${t.c > 1 ? `, coefficient ${t.c}` : ''}">`
        + miniDiagram(t.lam, cell)
        + `<span class="lr-name">${t.c > 1 ? `<span class="lr-mult">${t.c}</span>` : ''}s${sub(t.lam)}</span></button>`;
    });
    termsEl.innerHTML = html;

    // Prefer the default triple; otherwise the term with the most tableaux.
    let pick = terms.findIndex((t) => name(t.lam) === '321' && muSel.value === '21' && nuSel.value === '21');
    if (pick < 0) pick = terms.reduce((b, t, i) => (t.c > terms[b].c ? i : b), 0);
    select(pick);
  }

  function select(i) {
    current = terms[i];
    termsEl.querySelectorAll('.lr-term').forEach((b) => {
      b.setAttribute('aria-pressed', String(Number(b.dataset.i) === i));
    });
    step = reduceMotion.matches ? current.cells.length : 0;
    renderDetail();
    restartTimer();
  }

  function renderDetail() {
    if (!current) return;
    const { lam, cells, tableaux, c } = current;
    const mu = muSel.value.split('').map(Number);
    const nu = nuSel.value.split('').map(Number);
    const avail = Math.max(200, detailEl.clientWidth);
    const gap = 22;
    const cell = Math.max(18, Math.min(30, Math.floor((avail - gap * (c - 1) - 2 * c) / (c * lam[0]))));
    const pos = new Map(cells.map(([r, cc], k) => [`${r},${cc}`, k]));

    let html = `<p class="lr-head"><math class="lr-eq"><msubsup><mi>c</mi><mrow><mn>${name(mu)}</mn><mo separator="true">,</mo><mn>${name(nu)}</mn></mrow><mn>${name(lam)}</mn></msubsup><mo>=</mo><mn>${c}</mn></math>`
      + `<span class="lr-count">${c === 1 ? 'one LR tableau' : `${c} LR tableaux`}</span></p><div class="lr-tabs">`;
    tableaux.forEach((T, ti) => {
      const w = lam[0] * cell, h = lam.length * cell;
      let body = '';
      lam.forEach((len, r) => {
        for (let cc = 0; cc < len; cc++) {
          const x = cc * cell, y = r * cell;
          if (cc < (mu[r] || 0)) {
            body += `<rect class="lr-mu" x="${x}" y="${y}" width="${cell}" height="${cell}"/>`;
          } else {
            const v = T[r][cc], k = pos.get(`${r},${cc}`);
            body += `<g class="lr-cell v${v}" data-k="${k}"><rect x="${x}" y="${y}" width="${cell}" height="${cell}"/>`
              + `<text x="${x + cell / 2}" y="${y + cell / 2}">${v}</text></g>`;
          }
        }
      });
      const rows = lam.map((len, r) => {
        const out = [];
        for (let cc = 0; cc < len; cc++) out.push(cc < (mu[r] || 0) ? '·' : T[r][cc]);
        return out.join(' ');
      }).join('; ');
      body = `<svg class="lr-svg" viewBox="-1 -1 ${w + 2} ${h + 2}" width="${w + 2}" height="${h + 2}" font-size="${Math.round(cell * 0.52)}" role="img" aria-label="LR tableau ${ti + 1}, rows: ${rows}">${body}</svg>`;

      // The letters read so far, stacked into a diagram: each letter v fills the
      // next cell in row v. The lattice condition says this is a partition at
      // every step, and it ends as ν (outlined faintly).
      const g = Math.max(16, Math.round(cell * 0.7));
      const seen = new Array(nu.length + 1).fill(0);
      let grow = '';
      nu.forEach((len, r) => {
        for (let cc = 0; cc < len; cc++) grow += `<rect class="lr-ghost" x="${cc * g}" y="${r * g}" width="${g}" height="${g}"/>`;
      });
      cells.forEach(([r, cc], k) => {
        const v = T[r][cc], x = seen[v]++ * g, y = (v - 1) * g;
        grow += `<g class="lr-cell lr-grow-cell v${v}" data-k="${k}"><rect x="${x}" y="${y}" width="${g}" height="${g}"/>`
          + `<text x="${x + g / 2}" y="${y + g / 2}">${v}</text></g>`;
      });
      const gw = nu[0] * g, gh = nu.length * g;
      const word = cells.map(([r, cc]) => T[r][cc]).join(' ');
      html += `<div class="lr-tab" data-t="${ti}">${body}`
        + '<div class="lr-nu"><span aria-hidden="true">filling of <i>ν</i></span>'
        + `<svg class="lr-grow" viewBox="-1 -1 ${gw + 2} ${gh + 2}" width="${gw + 2}" height="${gh + 2}" font-size="${Math.round(g * 0.55)}"`
        + ` role="img" aria-label="Reading word ${word}; the letters read so far form a partition at every step, ending at ${tuple(nu)}">${grow}</svg></div></div>`;
    });
    detailEl.innerHTML = html + '</div>';
    paintStep();
  }

  // Walk each reading word one letter at a time: the tableau cell being read and
  // the cell it adds to the growing partition light up together.
  function paintStep() {
    if (!current) return;
    const { cells } = current;
    detailEl.querySelectorAll('.lr-tab [data-k]').forEach((node) => {
      const k = Number(node.dataset.k);
      node.classList.toggle('is-read', k < step);
      node.classList.toggle('is-cursor', k === step - 1 && step <= cells.length && !reduceMotion.matches);
    });
  }

  function tick() {
    if (!current) return;
    step = step >= current.cells.length + 2 ? 0 : step + 1;
    paintStep();
  }

  function restartTimer() {
    clearInterval(timer);
    timer = null;
    if (!reduceMotion.matches && visible && !document.hidden) timer = setInterval(tick, STEP_MS);
  }

  // --------------------------------------------------------------- wiring

  muSel.addEventListener('change', renderTerms);
  nuSel.addEventListener('change', renderTerms);
  termsEl.addEventListener('click', (e) => {
    const b = e.target.closest('.lr-term');
    if (b) select(Number(b.dataset.i));
  });
  document.addEventListener('visibilitychange', restartTimer);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      restartTimer();
    }).observe(root);
  }
  if ('ResizeObserver' in window) {
    let lastW = 0;
    new ResizeObserver(() => {
      const w = detailEl.clientWidth;
      if (Math.abs(w - lastW) > 4) { lastW = w; renderDetail(); }
    }).observe(detailEl);
  }

  renderTerms();
})();
