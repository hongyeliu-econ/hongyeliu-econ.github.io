(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const random = (min, max) => min + Math.random() * (max - min);

  function repeat(action, min, max) {
    let timer;
    function schedule() {
      timer = setTimeout(() => {
        action();
        schedule();
      }, random(min, max));
    }
    schedule();
    return () => clearTimeout(timer);
  }

  // Each SVG is a same-origin document. Leave its static artwork intact without JS.
  function motion(selector, start) {
    const object = document.querySelector(selector);
    if (!object) return;
    let stop, current;
    let visible = true;
    function sync() {
      const svg = visible && !document.hidden && !reduced.matches
        ? object.contentDocument?.querySelector('svg') : null;
      if (current === svg) return;
      stop?.();
      current = svg;
      stop = svg ? start(svg) : null;
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        sync();
      }, { rootMargin: '80px' }).observe(object);
    }
    object.addEventListener('load', sync);
    document.addEventListener('visibilitychange', sync);
    reduced.addEventListener('change', sync);
    sync();
  }

  motion('.portrait object', svg => {
    const symbols = Array.from(svg.querySelectorAll('[data-period]'), (shape, i) => {
      const period = Number(shape.dataset.period) * 1000;
      return shape.animate([{ transform: 'scale(.82)' }, { transform: 'scale(1.18)' }], {
        duration: period / 2, delay: -period * (i + 1) / 6,
        iterations: Infinity, direction: 'alternate', easing: 'ease-in-out'
      });
    });
    const eyes = svg.querySelectorAll('#eye animate');
    const cancelBlink = repeat(() => eyes.forEach(anim => anim.beginElement()), 5000, 10000);
    return () => {
      cancelBlink();
      eyes.forEach(anim => anim.endElement());
      symbols.forEach(animation => animation.cancel());
    };
  });

  motion('.emblem object', svg => {
    const ring = svg.querySelector('#thorns');
    if (!ring) return;
    let angle = 0;
    let turn;
    const cancelTurn = repeat(() => {
      const from = angle;
      angle += (Math.random() < .5 ? -1 : 1) * random(42, 118);
      turn = ring.animate([
        { transform: `rotate(${from}deg)` }, { transform: `rotate(${angle}deg)` }
      ], { duration: random(2600, 4400), easing: 'cubic-bezier(.45,0,.22,1)' });
      ring.style.transform = `rotate(${angle}deg)`;
    }, 8000, 15000);
    return () => {
      cancelTurn();
      turn?.cancel();
      ring.style.removeProperty('transform');
    };
  });
})();
