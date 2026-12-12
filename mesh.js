// Silver filaments on a single full-window canvas.
(() => {
  const canvas = document.getElementById('background');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const desktop = matchMedia('(min-width: 901px) and (hover: hover) and (pointer: fine)');
  const pointer = { x: 0, y: 0, dx: 0, dy: 0, active: false };
  const clamp = n => Math.max(0, Math.min(1, n));
  let width, height, compact, dark, steps, gap, gradient, ribbons, stroke, boat;
  let time = 0, frame = 0, last = 0, settling = 0;

  // A smooth spine for each ribbon, with equally spaced heights expressed
  // as fractions of the view. Extrapolate the slope at the two edges.
  function spline(heights, u) {
    const x = u * (heights.length - 1);
    const i = Math.min(Math.floor(x), heights.length - 2);
    const f = x - i;
    const a = heights[i], b = heights[i + 1];
    const m = (b - (heights[i - 1] ?? 2*a - b)) / 2;
    const n = ((heights[i + 2] ?? 2*b - a) - a) / 2;
    return a + f * (m + f * (3*(b-a) - 2*m - n + f * (2*(a-b) + m + n)));
  }

  function ink() {
    const gradient = ctx.createLinearGradient(0, 0, width, 0);
    const color = dark ? '230,231,237' : '66,67,74';
    // Hold back contrast behind the name and biography.
    const stops = compact
      ? [[0,.84],[.16,.19],[.44,.09],[.7,.19],[.87,.36],[1,.86]]
      : [[0,1],[.1,.55],[.22,.10],[.42,.095],[.57,.34],[.71,.66],[.9,.9],[1,1]];
    for (const [x, opacity] of stops) {
      gradient.addColorStop(x, 'rgba(' + color + ',' + opacity + ')');
    }
    return gradient;
  }

  function makeRibbon(heights, count, back) {
    const columns = Array.from({ length: steps + 1 }, (_, i) => ({
      x: i * gap, u: i / steps, base: spline(heights, i / steps)
    }));
    const series = () => new Float32Array(steps + 1);
    const lines = Array.from({ length: count }, (_, i) => {
      const v = 2 * i / (count - 1) - 1;
      return {
        v, curl: v*v - .4, sin: Math.sin(3.3*v), cos: Math.cos(3.3*v),
        alpha: (back ? .125 : .205) * (.34 + .66 * Math.sqrt(1 - v*v)),
        y: series(), offset: series(), speed: series()
      };
    });
    return { back, columns, lines };
  }

  function shape({ columns, back }) {
    const scale = compact ? Math.min(510, width * .98) : Math.min(height, 930, width * .84);
    const origin = compact ? Math.min(height * .36, 298) - scale * .5
                           : Math.min(78, (height - scale) * .29);
    const t = time * (back ? -.147 : .19);
    const drift = .46 * Math.sin(t * .61) + .26 * Math.sin(t * 1.37);
    const breadth = scale * (back ? .093 : .132);
    // Each cross-section turns and curls independently. Slowly traveling
    // folds spread the strands, then gather them into a fine bright edge.
    for (const c of columns) {
      const u = c.u;
      const wind = Math.sin(8.6*u - t + drift) + .48 * Math.sin(17*u + 1.31*t + .8);
      const turn = 9.5*u + (back ? 2.2 : -.62) + drift + .52*wind;
      const roll = 14.1*u - .83*t + .6*Math.sin(6*u + .59*t) + (back ? 0 : 1.4);
      c.center = origin + scale * (c.base + .034*wind + .018*Math.sin(12*u - .63*t + 1));
      c.span = breadth * (.28 + .93*Math.cos(turn));
      c.fold = breadth * .83 * Math.sin(turn + .46);
      c.sine = breadth * .38 * Math.cos(roll);
      c.cosine = breadth * .38 * Math.sin(roll);
    }
  }

  // A damped wave along each thread. A stroke transfers momentum normal
  // to the curve. The resulting disturbance keeps travelling after release.
  function disturb(line, columns, dt, back, grip) {
    const { offset, speed, y } = line;
    const radius = Math.min(205, width * .37);
    const reach = 1 / (radius * radius);
    const rate = (back ? 270 : 340) / Math.max(5, gap);
    const substeps = Math.ceil(dt * 90);
    const h = dt / substeps;
    if (grip > 0) {
      const start = Math.max(0, Math.floor((pointer.x - radius) / gap));
      const end = Math.min(steps, Math.ceil((pointer.x + radius) / gap));
      for (let i = start; i <= end; i++) {
        const dx = pointer.x - columns[i].x, dy = pointer.y - y[i];
        const q = 1 - (dx*dx + dy*dy) * reach;
        if (q <= 0) continue;
        const slope = (y[Math.min(i + 1, steps)] - y[Math.max(i - 1, 0)]) / (2*gap);
        const drag = (pointer.dy - slope*pointer.dx) / Math.hypot(1, slope);
        const impulse = Math.max(-55, Math.min(55, drag)) * 4.8;
        speed[i] += q*q * (impulse + grip*dt * (dy*37 + radius*5)) * (back ? .68 : 1);
      }
    }
    for (let s = 0; s < substeps; s++) {
      for (let i = 0; i <= steps; i++) {
        const bend = (offset[i-1] ?? offset[i]) + (offset[i+1] ?? offset[i]) - 2*offset[i];
        speed[i] += h * (rate*rate*bend - 61*offset[i] - 7.3*speed[i]);
      }
      for (let i = 0; i <= steps; i++) offset[i] += h * speed[i];
    }
  }

  function draw(dt) {
    if (!width || !height) return;
    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = gradient;
    ctx.lineJoin = 'round';
    // Ease the pull away when the cursor rests. Leave the threads moving
    // freely for another 1.6 seconds before suspending the wave solver.
    const grip = pointer.active ? clamp((settling - last - 1600) / 500) : 0;
    for (const ribbon of ribbons) {
      shape(ribbon);
      const { columns, lines, back } = ribbon;
      ctx.lineWidth = compact ? .64 : back ? .72 : .82;
      for (const line of lines) {
        if (dt && settling > last) disturb(line, columns, dt, back, grip);
        const { y, v, offset } = line;
        ctx.globalAlpha = line.alpha * (dark ? .76 : 1);
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const c = columns[i];
          y[i] = c.center + c.span*v + c.fold*line.curl + c.sine*line.sin + c.cosine*line.cos + offset[i];
          ctx.lineTo(c.x, y[i]);
        }
        ctx.stroke();
      }
    }
    pointer.dx = pointer.dy = 0;
    ctx.globalAlpha = 1;
    if (boat) sail();
  }

  // Sample the same moving vertices for the hidden paper boat.
  function surface(line, x) {
    const column = clamp(x / width) * steps;
    const i = Math.min(steps - 1, Math.floor(column));
    return line.y[i] + (line.y[i+1] - line.y[i]) * (column - i);
  }

  function play(event, now) {
    if (boat || !desktop.matches || reduced.matches || event.pointerType !== 'mouse' ||
        event.type !== 'pointermove' || event.buttons || !ribbons) {
      stroke = null;
      return;
    }
    const {x, y} = pointer;
    if (!ribbons.some(ribbon => ribbon.lines.some(line => Math.abs(surface(line, x) - y) < 90))) return;
    if (!stroke || now - stroke.last > 2600) {
      stroke = { x, y, last: now, dx: 0, dy: 0, count: 0 };
      return;
    }
    const dx = x - stroke.x, dy = y - stroke.y;
    const length = Math.hypot(dx, dy);
    if (length < 52) return;
    // Count new directions, independent of mouse polling rate. One long
    // sweep counts only once, even if it spans the entire viewport.
    if (dx * stroke.dx + dy * stroke.dy < .25 * length) stroke.count++;
    Object.assign(stroke, { x, y, last: now, dx: dx / length, dy: dy / length });
    if (stroke.count < 8) return;
    const direction = x > width / 2 ? 1 : -1;
    const gutter = document.getElementById('about').getBoundingClientRect().left;
    boat = { start: time, direction, gutter, distance: Math.min(244, Math.max(44, gutter - 36)) };
    stroke = null;
  }

  // A pointed maple silhouette, with a bent stem and two lighter paper folds.
  const maple = new Path2D(
    'M0 -11 L2 -6 L4 -7 L3 -1 L7 -6 L7 -3 L11 -4 L9 0 L10 1 L4 4 L5 6 L.5 5 ' +
    'Q.8 9 -1 11 L-2 10 Q0 8 -.5 5 L-5 6 L-4 4 L-10 1 L-9 0 L-11 -4 L-7 -3 L-7 -6 L-3 -1 L-4 -7 L-2 -6Z'
  );
  const facets = new Path2D('M0 -11 L2 -6 L4 -7 L3 -1 L0 5Z M0 5 L-11 -4 L-7 -3 L-7 -6 L-3 -1Z');
  const scarlet = ['#c12936', '#e24637', '#a81e37'];
  const vermilion = ['#ff685b', '#ff8870', '#ee4d5c'];

  function flutter(elapsed, inset, y, fade) {
    // Local +x follows the bow. Keep the eddy in the margin as the boat
    // approaches either edge, letting the last leaves trail in its wake.
    const ahead = Math.min(60, inset - 12);
    const astern = Math.min(84, boat.gutter - inset - 12);
    const lift = Math.min(114, y - 23);
    const breeze = .38 * Math.sin(2.1 * elapsed);
    const colors = dark ? vermilion : scarlet;
    for (let i = 0; i < 6; i++) {
      const age = (elapsed / (4.2 + .23 * Math.sin(i)) + i / 6) % 1;
      const turn = (1.65 + .15 * Math.cos(2 * i)) * elapsed + 1.4 * i + breeze;
      const depth = Math.sin(turn);
      const x = (ahead - astern + (ahead + astern) * Math.cos(turn)) / 2;
      const h = -lift * (1 - age) - 5 - 6 * depth;
      const size = .77 + .15 * depth;
      const roll = Math.cos(1.1 * Math.sin(turn * 1.7) + .65 * Math.sin(i * 2));
      ctx.save();
      ctx.globalAlpha = fade * clamp(age * 7) * clamp((1 - age) * 5) * (.86 + .14 * depth);
      ctx.translate(x, h);
      ctx.rotate(i + .9 * Math.cos(turn) + .55 * elapsed * (i % 2 ? 1 : -1));
      ctx.scale(size * roll, size);
      ctx.fillStyle = colors[i % colors.length];
      ctx.fill(maple);
      ctx.fillStyle = 'rgba(255,197,144,.38)';
      ctx.fill(facets);
      ctx.restore();
    }
  }

  function sail() {
    const elapsed = time - boat.start;
    const progress = elapsed / 6;
    if (progress >= 1) { boat = null; return; }
    const { direction, distance } = boat;
    const inset = distance * (1 - progress) + 12;
    const x = direction > 0 ? width - inset : inset;
    const lines = ribbons[1].lines;
    const path = lines[Math.floor(lines.length * (direction > 0 ? .7 : .48))];
    const water = x => Math.max(116, surface(path, x));
    const y = water(x);
    const slope = (water(x + 16) - water(x - 16)) / 32;
    const fade = clamp(progress * 8) * clamp((1 - progress) * 5);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(x, y);
    ctx.scale(direction, 1);
    flutter(elapsed, inset, y, fade);
    ctx.rotate(.35 * Math.atan(slope * direction) + .055 * Math.sin(4 * time));

    // A narrow wake and three small reflections trail the paper folds.
    ctx.strokeStyle = dark ? '#f4a8a8' : '#9c3744';
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      const p = (progress * 4 + i / 3) % 1;
      ctx.globalAlpha = fade * .6 * (1 - p);
      ctx.beginPath();
      ctx.moveTo(-9 - p * 51, 2 + i * 3);
      ctx.quadraticCurveTo(-3 - p * 49, 4 + i * 3, 9 - p * 47, 2 + i * 3);
      ctx.stroke();
      const radius = 3.6 * Math.sin(Math.PI * p);
      ctx.save();
      ctx.translate(-22 - 45 * p, -8 - 8 * i - 12 * p);
      ctx.scale(radius, radius);
      ctx.fillStyle = dark ? '#ffdd9b' : '#b2782a';
      ctx.globalAlpha = fade * .9;
      ctx.fill(glint);
      ctx.restore();
    }
    ctx.globalAlpha = fade;
    ctx.translate(0, 1.4 * Math.sin(time * 3.5));
    for (const [fold, day, night] of paper) {
      ctx.fillStyle = dark ? night : day;
      ctx.fill(fold);
    }
    ctx.restore();
  }
  const glint = new Path2D('M0 -1.4 Q.1 -.1 1 0 Q.1 .1 0 1.4 Q-.1 .1 -1 0 Q-.1 -.1 0 -1.4');
  const paper = [
    [new Path2D('M-25 -14 L0 -17 L25 -14 L0 -4Z'), '#722135', '#a1404b'],
    [new Path2D('M-16 -7 L1 -27 L16 -7Z'), '#e67a6c', '#f9a098'],
    [new Path2D('M1 -27 L16 -7 L0 -5Z'), '#ffcfb5', '#ffdfc4'],
    [new Path2D('M-25 -14 L14 0 L-14 0Z'), '#932a3d', '#cc505b'],
    [new Path2D('M25 -14 L14 0 L-14 0Z'), '#c8444a', '#f27870']
  ];

  function request() {
    if (!frame && !document.hidden && !reduced.matches) frame = requestAnimationFrame(tick);
  }
  function tick(now) {
    frame = 0;
    if (document.hidden || reduced.matches) return;
    const interval = boat || now < settling ? 15 : 31;
    if (!last || now - last >= interval) {
      const dt = last ? Math.min(.05, (now - last) / 1000) : 0;
      last = now;
      time += dt;
      draw(dt);
    }
    request();
  }

  function release() {
    stroke = null;
    pointer.active = false;
    pointer.dx = pointer.dy = 0;
    settling = performance.now() + 1800;
  }
  function follow(event) {
    if (reduced.matches || !event.isPrimary || !ribbons) return;
    const now = performance.now();
    if (pointer.active && now < settling) {
      pointer.dx += event.clientX - pointer.x;
      pointer.dy += event.clientY - pointer.y;
    }
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.active = true;
    settling = now + 2250;
    play(event, now);
  }

  function theme() {
    dark = root.dataset.theme === 'dark';
    if (!width || !height) return;
    gradient = ink();
    draw(0);
  }
  function layout() {
    release();
    boat = null;
    settling = 0;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(Math.max(devicePixelRatio || 1, 1.5), 2, 3500 / Math.max(width, height));
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    compact = width <= 720;
    steps = Math.min(320, Math.max(40, Math.round(width / 8)));
    gap = width / steps;
    ribbons = [
      makeRibbon([.63,.45,.32,.46,.60,.51,.43,.46,.24], compact ? 24 : 46, true),
      makeRibbon([.32,.49,.58,.53,.64,.55,.30,.14,.24], compact ? 46 : 86, false)
    ];
    theme();
    request();
  }
  function pause() {
    cancelAnimationFrame(frame);
    frame = last = 0;
    boat = null;
    release();
  }

  window.addEventListener('pointermove', follow, { passive: true });
  window.addEventListener('pointerdown', follow, { passive: true });
  window.addEventListener('pointerup', event => { if (event.pointerType !== 'mouse') release(); });
  window.addEventListener('pointercancel', release);
  root.addEventListener('pointerleave', release);
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => document.hidden ? pause() : request());
  desktop.addEventListener('change', () => { stroke = boat = null; });
  reduced.addEventListener('change', () => { pause(); layout(); });
  new MutationObserver(theme).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  new ResizeObserver(layout).observe(canvas);
})();
