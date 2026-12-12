(() => {
  const root = document.documentElement;
  const theme = document.querySelector('#theme');
  const themeColor = document.querySelector('meta[name="theme-color"]');
  function showTheme() {
    const dark = root.dataset.theme === 'dark';
    theme.setAttribute('aria-pressed', String(dark));
    themeColor.content = dark ? '#141416' : '#f5f5f6';
  }
  theme.hidden = false;
  showTheme();
  theme.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('theme', root.dataset.theme); } catch {}
    showTheme();
  });

  // The paper and citation are also readable without JavaScript.
  const toggles = document.querySelectorAll('[aria-controls]');
  function disclose(button, open) {
    button.setAttribute('aria-expanded', String(open));
    document.getElementById(button.getAttribute('aria-controls')).hidden = !open;
  }
  toggles.forEach(button => {
    disclose(button, false);
    button.hidden = false;
    button.addEventListener('click', () => {
      const open = button.getAttribute('aria-expanded') === 'false';
      toggles.forEach(item => disclose(item, item === button && open));
    });
  });

  const copy = document.querySelector('.copy');
  const citation = document.querySelector('#bibtex code');
  let resetCopy;
  copy.hidden = false;
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(citation.textContent);
      copy.textContent = 'Copied!';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(citation);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      copy.textContent = 'Text selected';
    }
    clearTimeout(resetCopy);
    resetCopy = setTimeout(() => { copy.textContent = 'Copy'; }, 2200);
  });

  const links = Array.from(document.querySelectorAll('nav a'));
  const sections = links.map(link => document.querySelector(link.hash));
  const header = document.querySelector('.masthead');
  let current, scheduled = false;
  function updateNav() {
    scheduled = false;
    const top = header.offsetHeight;
    const bottom = scrollY + innerHeight >= root.scrollHeight - 2;
    let index = 0;
    const requested = links.findIndex(link => link.hash === location.hash);
    const tops = sections.map(section => section.getBoundingClientRect().top);
    tops.forEach((position, i) => {
      if (position <= top + innerHeight * .26) index = i;
    });
    // On tall screens the two lower sections can share a scroll position.
    // Keep the selected anchor active when the paper expands in place.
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
  document.querySelector('#year').textContent = new Date().getFullYear();
})();
