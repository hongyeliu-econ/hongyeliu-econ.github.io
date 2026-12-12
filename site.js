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
  const appearance = byId('appearance');
  const header = document.querySelector('.masthead');
  const nav = byId('sections');
  const preferences = byId('preferences');
  const mobile = matchMedia('(max-width: 720px)');
  let active;
  function closePanel(restore = false) {
    if (!active) return;
    const trigger = active;
    active = null;
    trigger.setAttribute('aria-expanded', 'false');
    nav.classList.remove('open');
    preferences.hidden = true;
    if (restore) trigger.focus({ preventScroll: true });
  }
  for (const trigger of [menu, appearance]) {
    trigger.addEventListener('click', event => {
      const wasOpen = active === trigger;
      closePanel();
      if (wasOpen) return;
      active = trigger;
      active.setAttribute('aria-expanded', 'true');
      if (trigger === menu) nav.classList.add('open');
      else preferences.hidden = false;
      if (!event.detail) {
        const next = trigger === menu ? nav.querySelector('a') : preferences.querySelector(':checked');
        next?.focus({ preventScroll: true });
      }
    });
  }
  function outside(event) {
    if (!active || active.contains(event.target) || byId(active.getAttribute('aria-controls')).contains(event.target)) return;
    closePanel();
  }
  document.addEventListener('pointerdown', outside);
  document.addEventListener('focusin', outside);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closePanel(true);
  });
  mobile.addEventListener('change', () => closePanel());
  nav.addEventListener('click', event => {
    if (event.target.closest('a')) closePanel();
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
  const sections = links.map(link => document.querySelector(link.hash));
  let current, scheduled = false;
  function updateNav() {
    scheduled = false;
    header.classList.toggle('scrolled', scrollY > 12);
    const top = header.offsetHeight;
    const bottom = scrollY + innerHeight >= root.scrollHeight - 2;
    const requested = links.findIndex(link => link.hash === location.hash);
    const tops = sections.map(section => section.getBoundingClientRect().top);
    let index = 0;
    tops.forEach((position, i) => {
      if (position <= top + innerHeight * .26) index = i;
    });
    // On tall screens, Research and Education may share a scroll position.
    if (bottom) {
      if (requested > 0 && tops[requested] >= top - 2) index = requested;
      else if (scrollY > 1) index = links.length - 1;
    } else if (requested > index && scrollY > 1 && tops[requested] < innerHeight * .48) {
      index = requested;
    }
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
