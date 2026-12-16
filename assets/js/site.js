(() => {
  const root = document.documentElement;
  const byId = id => document.getElementById(id);
  const theme = byId('theme');
  const themeColor = document.querySelector('meta[name="theme-color"]');
  function showTheme() {
    const dark = root.dataset.theme === 'dark';
    theme.setAttribute('aria-pressed', String(dark));
    themeColor.content = dark ? '#161618' : '#f6f6f6';
  }
  theme.hidden = false;
  showTheme();
  theme.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('theme', root.dataset.theme); } catch {}
    showTheme();
  });

  const menu = byId('menu');
  const header = document.querySelector('.masthead');
  const nav = byId('sections');
  const mobile = matchMedia('(max-width: 720px)');
  function closeMenu(restore = false) {
    if (!nav.classList.contains('open')) return;
    menu.setAttribute('aria-expanded', 'false');
    nav.classList.remove('open');
    if (restore) menu.focus({ preventScroll: true });
  }
  menu.addEventListener('click', event => {
    if (nav.classList.contains('open')) return closeMenu();
    menu.setAttribute('aria-expanded', 'true');
    nav.classList.add('open');
    if (!event.detail) nav.querySelector('a')?.focus({ preventScroll: true });
  });
  function outside(event) {
    if (!menu.contains(event.target) && !nav.contains(event.target)) closeMenu();
  }
  document.addEventListener('pointerdown', outside);
  document.addEventListener('focusin', outside);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeMenu(true);
  });
  mobile.addEventListener('change', () => closeMenu());
  nav.addEventListener('click', event => {
    if (event.target.closest('a')) closeMenu();
  });
  menu.hidden = false;
  root.classList.add('ready');

  for (const button of document.querySelectorAll('[data-copy]')) {
    const source = byId(button.dataset.copy);
    const feedback = button.nextElementSibling;
    let reset;
    button.hidden = false;
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(source.textContent.trim());
        feedback.textContent = 'Copied';
      } catch {
        const range = document.createRange();
        range.selectNodeContents(source);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        feedback.textContent = 'Text selected';
      }
      clearTimeout(reset);
      reset = setTimeout(() => { feedback.textContent = ''; }, 2200);
    });
  }

  const links = Array.from(nav.querySelectorAll('a'));
  const hashes = links.map(link => link.hash);
  const sections = hashes.map(hash => document.querySelector(hash));
  let current, scheduled = false;
  function updateNav() {
    scheduled = false;
    const y = scrollY;
    const height = innerHeight;
    const top = header.offsetHeight;
    const bottom = y + height >= root.scrollHeight - 2;
    const requested = hashes.indexOf(location.hash);
    // About is the default. Only the remaining sections can change the result.
    let index = 0, requestedTop;
    for (let i = 1; i < sections.length; i++) {
      const position = sections[i].getBoundingClientRect().top;
      if (i === requested) requestedTop = position;
      if (position <= top + height * .26) index = i;
    }
    // On tall screens, Research and Education may share a scroll position.
    if (bottom) {
      if (requested > 0 && requestedTop >= top - 2) index = requested;
      else if (y > 1) index = links.length - 1;
    } else if (requested > index && y > 1 && requestedTop < height * .48) {
      index = requested;
    }
    // Read layout before changing the sticky header's style.
    header.classList.toggle('scrolled', y > 12);
    if (current === index) return;
    current = index;
    links.forEach((link, i) => {
      if (i === index) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }
  function scheduleNav() {
    if (!scheduled) requestAnimationFrame(updateNav);
    scheduled = true;
  }
  ['scroll', 'hashchange', 'resize', 'load'].forEach(name =>
    window.addEventListener(name, scheduleNav, { passive: true }));
  new ResizeObserver(scheduleNav).observe(document.body);
  updateNav();
  byId('year').textContent = new Date().getFullYear();
})();
