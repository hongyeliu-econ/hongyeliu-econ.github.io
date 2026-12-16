// One renderer runs either in a dedicated worker or on the page.
(() => {
  if (typeof document === 'undefined') {
    if (typeof requestAnimationFrame !== 'function' || typeof Path2D !== 'function') {
      self.postMessage({ fallback: true });
      return;
    }
    let render;
    self.onmessage = ({ data }) => {
      if (data.canvas) {
        render = createScene(data.canvas, level => self.postMessage({ level }));
        if (!render) self.postMessage({ fallback: true });
      } else render?.(data);
    };
    // Check actual animation-frame support before transferring the visible canvas.
    requestAnimationFrame(() => self.postMessage({ ready: true }));
    return;
  }

  let canvas = document.getElementById('background');
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const desktop = matchMedia('(min-width: 901px) and (hover: hover) and (pointer: fine)');
  let send, worker, timeout;
  function quality(level) {
    root.classList.toggle('light-backdrop', level > 0);
  }
  function configure() {
    if (!send) return;
    send({
      type: 'view', width: canvas.clientWidth, height: canvas.clientHeight,
      dpr: devicePixelRatio || 1, dark: root.dataset.theme === 'dark',
      hidden: document.hidden, reduced: reduced.matches, desktop: desktop.matches,
      gutter: document.getElementById('about').getBoundingClientRect().left
    });
  }
  const size = new ResizeObserver(configure);
  size.observe(canvas);
  new MutationObserver(configure).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  document.addEventListener('visibilitychange', configure);
  reduced.addEventListener('change', configure);
  desktop.addEventListener('change', configure);
  // A window can move between displays without changing its CSS dimensions.
  function watchScale() {
    matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener('change', () => {
      watchScale();
      configure();
    }, { once: true });
  }
  watchScale();

  function follow(event) {
    if (!send || reduced.matches || !event.isPrimary || document.hidden) return;
    send({ type: 'pointer', x: event.clientX, y: event.clientY,
      play: event.type === 'pointermove' && event.pointerType === 'mouse' && !event.buttons });
  }
  const release = () => send?.({ type: 'release' });
  window.addEventListener('pointermove', follow, { passive: true });
  window.addEventListener('pointerdown', follow, { passive: true });
  window.addEventListener('pointerup', event => { if (event.pointerType !== 'mouse') release(); });
  window.addEventListener('pointercancel', release);
  root.addEventListener('pointerleave', release);
  window.addEventListener('blur', release);

  function fallback() {
    clearTimeout(timeout);
    if (worker) worker.onerror = worker.onmessageerror = worker.onmessage = null;
    worker?.terminate();
    worker = null;
    if (send) {
      // After a transfer the old element can no longer acquire a 2D context.
      const replacement = canvas.cloneNode(false);
      size.disconnect();
      canvas.replaceWith(replacement);
      canvas = replacement;
      size.observe(canvas);
      quality(0);
    }
    send = createScene(canvas, quality);
    configure();
  }

  if (!canvas.transferControlToOffscreen || !window.Worker || !document.currentScript?.src ||
      location.protocol === 'file:' || reduced.matches) return fallback();
  try {
    worker = new Worker(document.currentScript.src);
    timeout = setTimeout(fallback, 1400);
    worker.onerror = worker.onmessageerror = fallback;
    worker.onmessage = ({ data }) => {
      if (!worker) return;
      if (data.fallback) return fallback();
      if (!data.ready) return quality(data.level);
      clearTimeout(timeout);
      try {
        const surface = canvas.transferControlToOffscreen();
        send = message => worker.postMessage(message);
        worker.postMessage({ canvas: surface }, [surface]);
        configure();
      } catch { fallback(); }
    };
  } catch { fallback(); }

  function createScene(canvas, onQuality) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pointer = { x: 0, y: 0, dx: 0, dy: 0, active: false };
    const clamp = n => Math.max(0, Math.min(1, n));
    let width, height, compact, dark, steps, gap, gradient, ribbons, stroke, boat;
    let dpr, hidden, reduced, desktop, gutter, radius, minY, maxY, weights, hairline;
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
          y: series(), offset: series(), speed: series(), lo: steps, hi: -1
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

    // With zero wave displacement the strand coefficients are bounded by
    // |v| <= 1, |curl| <= .6 and |sin|, |cos| <= 1. Allow a pixel for rounding.
    function outsideRestingBand(i, y) {
      let low = Infinity, high = -Infinity;
      for (const ribbon of ribbons) {
        const c = ribbon.columns[i];
        const extent = Math.abs(c.span) + .6*Math.abs(c.fold) + Math.abs(c.sine) + Math.abs(c.cosine) + 1;
        low = Math.min(low, c.center - extent);
        high = Math.max(high, c.center + extent);
      }
      return y < low - radius || y > high + radius;
    }

    // Check the entire footprint, so a steep strand still responds from the side.
    function near(x, y) {
      const start = Math.max(0, Math.floor((x - radius) / gap));
      const end = Math.min(steps, Math.ceil((x + radius) / gap));
      // Start at the nearest column, then check the remaining footprint.
      // A column is valid for every pointer event until the next draw.
      const center = Math.max(start, Math.min(end, Math.round(x / gap)));
      const radiusSquared = radius * radius;
      for (let n = 0; n <= end - start; n++) {
        const i = n <= center - start ? center - n : start + n;
        const dx = x - i*gap;
        if (dx*dx >= radiusSquared) continue;
        if (minY[i] === Infinity) {
          if (settling <= last && outsideRestingBand(i, y)) continue;
          let low = Infinity, high = -Infinity;
          for (const ribbon of ribbons) {
            for (const line of ribbon.lines) {
              const value = line.y[i];
              if (value < low) low = value;
              if (value > high) high = value;
            }
          }
          minY[i] = low;
          maxY[i] = high;
        }
        const dy = Math.max(0, minY[i] - y, y - maxY[i]);
        if (dx*dx + dy*dy < radiusSquared) return true;
      }
      return false;
    }

    // Compute the horizontal falloff just once, shared by all 132 strands.
    function footprint() {
      const grip = pointer.active ? clamp((settling - last - 1600) / 500) : 0;
      if (!grip) return null;
      const start = Math.max(0, Math.floor((pointer.x - radius) / gap));
      const end = Math.min(steps, Math.ceil((pointer.x + radius) / gap));
      const reach = 1 / (radius * radius);
      for (let i = start; i <= end; i++) {
        const dx = pointer.x - i*gap;
        weights[i] = 1 - dx*dx*reach;
      }
      return { start, end, grip, reach };
    }

    // Each finite-difference step can only affect the next vertex on either side.
    // Grow the simulated span with the wave instead of clipping it to the cursor.
    function disturb(line, dt, back, pull) {
      const { offset, speed, y } = line;
      let { lo, hi } = line;
      if (pull) {
        const { start, end, grip, reach } = pull;
        for (let i = start; i <= end; i++) {
          const dy = pointer.y - y[i];
          const q = weights[i] - dy*dy*reach;
          if (q <= 0) continue;
          const slope = (y[Math.min(i+1, steps)] - y[Math.max(i-1, 0)]) / (2*gap);
          const drag = (pointer.dy - slope*pointer.dx) / Math.sqrt(1 + slope*slope);
          const impulse = Math.max(-55, Math.min(55, drag)) * 4.8;
          speed[i] += q*q * (impulse + grip*dt * (dy*37 + radius*5)) * (back ? .68 : 1);
          lo = Math.min(lo, i);
          hi = Math.max(hi, i);
        }
      }
      if (lo > hi) return;
      const rate = (back ? 270 : 340) / Math.max(5, gap);
      const substeps = Math.ceil(dt * 90);
      const h = dt / substeps;
      for (let s = 0; s < substeps; s++) {
        lo = Math.max(0, lo-1);
        hi = Math.min(steps, hi+1);
        // Carry the old left neighbour. Every bend still uses the previous
        // step's three positions, even though we update this array in place.
        let left = offset[lo ? lo-1 : 0];
        for (let i = lo; i <= hi; i++) {
          const center = offset[i];
          const bend = left + offset[i < steps ? i+1 : steps] - 2*center;
          speed[i] += h * (rate*rate*bend - 61*center - 7.3*speed[i]);
          offset[i] = center + h*speed[i];
          left = center;
        }
      }
      // Discard only negligible tails. Both displacement and velocity must be
      // at rest so we never cut off a wave as it crosses its equilibrium.
      while (lo <= hi && Math.abs(offset[lo]) < .0001 && Math.abs(speed[lo]) < .001) {
        offset[lo] = speed[lo] = 0;
        lo++;
      }
      while (hi >= lo && Math.abs(offset[hi]) < .0001 && Math.abs(speed[hi]) < .001) {
        offset[hi] = speed[hi] = 0;
        hi--;
      }
      if (lo > hi) { lo = steps; hi = -1; }
      line.lo = lo;
      line.hi = hi;
    }

    function draw(dt) {
      if (!width || !height) return;
      ctx.clearRect(0, 0, width, height);
      ctx.strokeStyle = gradient;
      ctx.lineJoin = 'round';
      const pull = dt && settling > last ? footprint() : null;
      minY.fill(Infinity); // Invalidate cached column bounds until needed.

      for (const ribbon of ribbons) {
        shape(ribbon);
        const { columns, lines, back } = ribbon;
        const count = columns.length;
        // Wider than one bitmap pixel, these long paths can be very costly
        // to stroke on high-DPI displays. Preserve ink density with alpha.
        const thickness = compact ? .64 : back ? .72 : .82;
        const pen = Math.min(thickness, hairline);
        ctx.lineWidth = pen;
        const opacity = (dark ? .76 : 1) * thickness / pen;
        for (const line of lines) {
          const { y, v, offset, curl, sin, cos } = line;
          if (dt && settling > last) {
            if (pull || line.hi >= 0) disturb(line, dt, back, pull);
          } else if (line.hi >= 0 && settling <= last) {
            offset.fill(0);
            line.speed.fill(0);
            line.lo = steps;
            line.hi = -1;
          }
          ctx.globalAlpha = line.alpha * opacity;
          for (let i = 0; i < count; i++) {
            const c = columns[i];
            y[i] = c.center + c.span*v + c.fold*curl + c.sine*sin + c.cosine*cos + offset[i];
          }
          // Keep every physics sample. Only omit a midpoint from the path
          // if the straight segment misses it by at most a quarter CSS pixel.
          ctx.beginPath();
          ctx.moveTo(0, y[0]);
          for (let i = 2; i <= steps; i += 2) {
            if (Math.abs(2*y[i-1] - y[i-2] - y[i]) > .5) ctx.lineTo(columns[i-1].x, y[i-1]);
            ctx.lineTo(columns[i].x, y[i]);
          }
          if (steps % 2) ctx.lineTo(width, y[steps]);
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

    function play(now) {
      const {x, y} = pointer;
      const fresh = !stroke || now - stroke.last > 2600;
      const dx = fresh ? 0 : x - stroke.x, dy = fresh ? 0 : y - stroke.y;
      const length = Math.hypot(dx, dy);
      if (!fresh && length < 52) return;
      if (!ribbons.some(ribbon => ribbon.lines.some(line => Math.abs(surface(line, x) - y) < 90))) return;
      if (fresh) {
        stroke = { x, y, last: now, dx: 0, dy: 0, count: 0 };
        return;
      }
      // Count new directions, independent of mouse polling rate. One long
      // sweep counts only once, even if it spans the entire viewport.
      if (dx * stroke.dx + dy * stroke.dy < .25 * length) stroke.count++;
      Object.assign(stroke, { x, y, last: now, dx: dx / length, dy: dy / length });
      if (stroke.count < 8) return;
      const direction = x > width / 2 ? 1 : -1;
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

    // Read the display cadence, independent of the less frequent background draws.
    // Integer divisors give equal spacing on 60, 75, 90, 120 and 144 Hz displays.
    const samples = new Float32Array(32);
    let sample = 0, pulse = 1000/60, previous = 0, due = 0, period = 0;
    let reference = 1000/30;
    let level = 0, windowStart = 0, late = 0, total = 0, stable = 0, refit = false;
    function observe(now, active) {
      const delta = now - previous;
      previous = now;
      if (delta <= 0 || !last) return;
      // A stall counts as a late frame, not as the display's refresh rate.
      if (delta <= 150) samples[sample++] = delta;
      if (sample === samples.length) {
        samples.sort();
        // Average the middle half to reject dropped frames and clock rounding.
        let mean = 0;
        for (let i = 8; i < 24; i++) mean += samples[i] / 16;
        const measured = Math.max(4, Math.min(1000/30, mean));
        // Remember a demonstrated cadence. A steady 30 or 40 Hz callback
        // stream alone is not evidence that the renderer is dropping frames.
        reference = Math.min(reference, measured);
        if (Math.abs(measured - pulse) > pulse * .05) pulse = measured;
        sample = 0;
      }
      // A single hiccup or window resize must not lower rendering quality.
      if (!windowStart) windowStart = now;
      total++;
      if (delta > Math.max(active ? 23 : 38, 1.35 * reference)) late++;
      if (now - windowStart < 2000) return;
      const slow = late > total * .20;
      stable = late < total * .025 ? stable + 1 : 0;
      const next = slow ? Math.min(2, level + 1) : stable >= 8 ? Math.max(0, level - 1) : level;
      windowStart = now;
      late = total = 0;
      if (next !== level) {
        stable = 0;
        level = next;
        onQuality(level);
        // Keep all strand displacements, boat position and simulation time.
        refit = true;
      }
    }

    function request() {
      if (!frame && !hidden && !reduced && width && height) frame = requestAnimationFrame(tick);
    }
    function tick(now) {
      frame = 0;
      if (hidden || reduced || !width || !height) return;
      const active = boat || now < settling;
      observe(now, active);
      // Leave time for scrolling and composition. Allow for small clock
      // errors so a 59.94/60 Hz display consistently draws every other tick.
      const target = active ? [30, 20, 15][level] : [20, 15, 10][level];
      const interval = pulse * Math.ceil(1000 / (pulse * target) - .05);
      if (interval !== period) {
        period = interval;
        due = last + interval;
      }
      // Keep fractional time instead of throwing away the remainder at every draw.
      if (!last || now + pulse * .36 >= due) {
        const elapsed = last ? (now - last) / 1000 : 0;
        if (!last || Math.abs(now - due) > pulse * .75) due = now;
        due += period;
        last = now;
        time += elapsed;
        if (refit) fitBitmap();
        draw(Math.min(.1, elapsed));
      }
      request();
    }

    function release() {
      stroke = null;
      pointer.active = false;
      pointer.dx = pointer.dy = 0;
      if (settling) settling = Math.min(settling, performance.now() + 1800);
    }
    function follow({x, y, play: gesture}) {
      if (reduced || hidden || !width || !height || !ribbons) return;
      const now = performance.now();
      if (pointer.active && now < settling) {
        pointer.dx += x - pointer.x;
        pointer.dy += y - pointer.y;
      }
      pointer.x = x;
      pointer.y = y;
      pointer.active = near(x, y);
      if (pointer.active) settling = now + 2250;
      if (!gesture || !desktop || boat) stroke = null;
      else if (pointer.active) play(now);
    }

    function fitBitmap() {
      refit = false;
      const budget = [4200000, 2900000, 1600000][level];
      const ratio = Math.min(dpr, 2, 3500 / Math.max(width, height), Math.sqrt(budget / (width * height)));
      const w = Math.max(1, Math.round(width * ratio)), h = Math.max(1, Math.round(height * ratio));
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      hairline = .99 / Math.max(w / width, h / height);
      ctx.setTransform(w / width, 0, 0, h / height, 0, 0);
      gradient = ink();
    }

    function view(state) {
      const resized = state.width !== width || state.height !== height;
      const changed = state.reduced !== reduced;
      const scale = dpr !== state.dpr;
      const resume = hidden && !state.hidden;
      const recolor = state.dark !== dark;
      if (state.desktop !== desktop) stroke = boat = null;
      ({ width, height, dpr, dark, hidden, reduced, desktop, gutter } = state);
      // Crossing displays can change pixel density without changing CSS size.
      // Discard the old timing window without restarting a wave or boat.
      if (hidden || resized || scale || changed) {
        reference = 1000/30;
        previous = sample = windowStart = late = total = stable = 0;
      }
      if (hidden || reduced || resized || changed) {
        cancelAnimationFrame(frame);
        frame = last = due = period = 0;
        release();
        settling = 0;
        boat = null;
      }
      if (!width || !height) return;
      if (resized || changed) {
        compact = width <= 720;
        steps = Math.min(320, Math.max(40, Math.round(width / 8)));
        gap = width / steps;
        radius = Math.min(205, width * .37);
        weights = new Float64Array(steps + 1);
        minY = new Float32Array(steps + 1);
        maxY = new Float32Array(steps + 1);
        ribbons = [
          makeRibbon([.63,.45,.32,.46,.60,.51,.43,.46,.24], compact ? 24 : 46, true),
          makeRibbon([.32,.49,.58,.53,.64,.55,.30,.14,.24], compact ? 46 : 86, false)
        ];
      }
      if (!hidden && (resized || changed || scale || recolor || resume)) {
        fitBitmap();
        draw(0);
      }
      request();
    }

    return message => {
      if (message.type === 'view') view(message);
      else if (message.type === 'pointer') follow(message);
      else release();
    };
  }
})();
