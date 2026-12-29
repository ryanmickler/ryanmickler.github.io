(() => {
  const root = document.documentElement;

  // Theme toggle. Dark is the default; an explicit choice is remembered.
  const toggle = document.querySelector('.theme-toggle');
  const label = () => {
    const next = root.dataset.theme === 'light' ? 'dark' : 'light';
    toggle.setAttribute('aria-label', `Switch to ${next} theme`);
    document.querySelector('meta[name="theme-color"]')
      .setAttribute('content', root.dataset.theme === 'light' ? '#f6f2ea' : '#0d0f12');
  };
  if (toggle) {
    label();
    toggle.addEventListener('click', () => {
      root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
      try { localStorage.setItem('theme', root.dataset.theme); } catch (e) {}
      label();
      document.dispatchEvent(new CustomEvent('themechange'));
    });
  }

  // Hairline under the sticky header once the page has scrolled.
  const header = document.querySelector('.site-header');
  const onScroll = () => header.classList.toggle('scrolled', window.scrollY > 8);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  // Highlight the nav link for the section in view.
  const links = new Map(
    [...document.querySelectorAll('.site-nav a')].map((a) => [a.getAttribute('href').slice(1), a])
  );
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        links.forEach((a) => a.removeAttribute('aria-current'));
        links.get(e.target.id)?.setAttribute('aria-current', 'true');
      }
    }, { rootMargin: '-45% 0px -50% 0px' });
    links.forEach((_, id) => { const s = document.getElementById(id); if (s) io.observe(s); });
  }

  // Paper figures open larger when clicked.
  const dialog = document.createElement('dialog');
  dialog.className = 'fig-dialog';
  dialog.addEventListener('click', () => dialog.close());
  document.body.append(dialog);
  document.querySelectorAll('.paper-fig').forEach((fig) => {
    fig.querySelector('button').addEventListener('click', () => {
      const big = document.createElement('figure');
      big.append(...[...fig.querySelectorAll('img, figcaption')].map((el) => el.cloneNode(true)));
      const img = big.querySelector('img');
      dialog.style.setProperty('--ratio', img.getAttribute('width') / img.getAttribute('height'));
      dialog.replaceChildren(big);
      dialog.showModal();
    });
  });

  const year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();
})();
