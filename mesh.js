/* Both backgrounds share a single fixed canvas, pointer and frame clock. */
(() => {
  const canvas = document.getElementById('background');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const toggle = document.getElementById('motion');
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const desktop = matchMedia('(min-width: 901px) and (hover: hover) and (pointer: fine)');
  const chooser = document.getElementById('preferences');
  const styles = Array.from(chooser.querySelectorAll('input[name=scene]'));
  let scene = 'waves';
  try {
    const saved = localStorage.getItem('scene');
    if (styles.some(option => option.value === saved)) scene = saved;
  } catch {}
  const pointer = { x: 0, y: 0, active: false };
  const ripple = { x: 0, y: 0, strength: 0 };
  let preference;
  try { preference = localStorage.getItem('motion'); } catch {}
  let motion = preference == null ? !reduced.matches : preference === 'on';
  let width, height, points, faces, edges, spacing, dark, waves;
  let frame = 0, last = 0, time = 0, settling = 0;
  const clamp = n => Math.max(0, Math.min(1, n));
  let stroke, boat;

  // Build a Delaunay triangulation once per layout. A new point replaces
  // the triangles whose circumcircles contain it, keeping the outer edges.
  function triangle(a, b, c) {
    const bx = b.x - a.x, by = b.y - a.y;
    const cx = c.x - a.x, cy = c.y - a.y;
    const det = 2 * (bx * cy - by * cx);
    if (Math.abs(det) < 1e-8) return null;
    const b2 = bx * bx + by * by, c2 = cx * cx + cy * cy;
    const x = (cy * b2 - by * c2) / det;
    const y = (bx * c2 - cx * b2) / det;
    return { a, b, c, x: a.x + x, y: a.y + y, r2: x * x + y * y };
  }
  const edgeKey = (p, q) => Math.min(p.id, q.id) * 10000 + Math.max(p.id, q.id);
  function triangulate(vertices) {
    const d = 10 * Math.max(width, height, spacing);
    let tris = [triangle({id: -3, x: -d, y: -d}, {id: -2, x: 2*d, y: -d}, {id: -1, x: 0, y: 2*d})];
    for (const p of vertices) {
      const border = new Map();
      function collect(a, b) {
        const key = edgeKey(a, b);
        if (border.has(key)) border.delete(key);
        else border.set(key, [a, b]);
      }
      tris = tris.filter(t => {
        if ((p.x - t.x) ** 2 + (p.y - t.y) ** 2 > t.r2) return true;
        collect(t.a, t.b);
        collect(t.b, t.c);
        collect(t.c, t.a);
        return false;
      });
      for (const [a, b] of border.values()) {
        const t = triangle(a, b, p);
        if (t) tris.push(t);
      }
    }
    return tris.filter(({a,b,c}) => a.id >= 0 && b.id >= 0 && c.id >= 0);
  }

  function buildMesh() {
    spacing = Math.max(width < 680 ? 81 : 111, Math.sqrt(width * height / 185));
    // A stable seed avoids flicker when the mobile browser chrome resizes.
    let seed = 4279;
    const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    points = [];
    for (let j = -1; j <= Math.ceil(height / spacing) + 1; j++) {
      for (let i = -1; i <= Math.ceil(width / spacing) + 1; i++) {
        const x = (i + (random() - .5) * .89) * spacing;
        const y = (j + (random() - .5) * .89) * spacing;
        const phase = random() * Math.PI * 2;
        const size = 1.05 + random() ** 2 * 1.45;
        // Lower the contrast at reading distance without interrupting the network.
        const fade = .30 + .70 * clamp(Math.hypot((x / width - .5) * 2.35, (y / height - .45) * 1.22)) ** 1.75;
        points.push({ id: points.length, x, y, ox: x, oy: y, phase, size, fade,
          dx: 0, dy: 0, vx: 0, vy: 0, focus: 0 });
      }
    }
    faces = triangulate(points);
    const lines = new Map();
    function line(a, b) {
      const key = edgeKey(a, b);
      if (!lines.has(key)) lines.set(key, {a, b, alpha: (.12 + random() * .18) * (a.fade + b.fade) / 2});
    }
    for (const t of faces) {
      const {a,b,c} = t;
      t.tint = Math.floor(random() * 3);
      t.alpha = random() ** 2.8 * .088 * (a.fade + b.fade + c.fade) / 3;
      line(a, b);
      line(b, c);
      line(c, a);
    }
    edges = [...lines.values()];
  }

  function advance(p, dt) {
    const x = p.ox + .10 * spacing * Math.cos(.37 * time + p.phase);
    const y = p.oy + .11 * spacing * Math.sin(.29 * time + p.phase * 2);
    const dx = pointer.x - x, dy = pointer.y - y;
    const reach = clamp(1 - Math.hypot(dx, dy) / Math.min(spacing * 2.15, 275));
    const force = pointer.active ? reach * reach * (3 - 2 * reach) : 0;
    const damp = Math.exp(-dt * 15);
    p.vx = (p.vx + (dx * force * .60 - p.dx) * dt * 205) * damp;
    p.vy = (p.vy + (dy * force * .60 - p.dy) * dt * 205) * damp;
    p.dx += p.vx * dt;
    p.dy += p.vy * dt;
    p.x = x + p.dx;
    p.y = y + p.dy;
    p.focus += (force * p.fade - p.focus) * (1 - Math.exp(-dt * 8));
  }

  function drawMesh(dt) {
    const palette = dark ? ['#bebec2', '#bbbbbe', '#f3f3f4'] : ['#929297', '#ababaf', '#68686b'];
    if (motion) for (const p of points) advance(p, dt);
    for (const {a, b, c, tint, alpha} of faces) {
      ctx.globalAlpha = alpha + (a.focus + b.focus + c.focus) * .027;
      ctx.fillStyle = palette[tint];
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = dark ? '#bcbcc2' : '#77777e';
    ctx.lineWidth = .85;
    for (const {a, b, alpha} of edges) {
      ctx.globalAlpha = alpha + (a.focus + b.focus) * .19;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.fillStyle = dark ? '#e3e3e5' : '#5b5b61';
    for (const p of points) {
      ctx.globalAlpha = clamp(p.fade * (.23 + .18 * p.size) + p.focus * .6);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size + p.focus * 1.75, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // A pleated strip projected into the viewport. Each line traces a fixed
  // coordinate across the surface. The folds darken where the lines converge.
  function buildWaves() {
    const compact = width <= 720;
    const count = compact ? 60 : 102;
    const steps = Math.min(280, Math.max(118, Math.round(width / 7)));
    const lines = [];
    const gradient = ctx.createLinearGradient(0, 0, width, 0);
    const rgb = dark ? '227,227,233' : '74,74,81';
    const stops = compact
      ? [[0,.88],[.15,.21],[.38,.12],[.65,.16],[.84,.36],[1,.94]]
      : [[0,1],[.14,.42],[.26,.13],[.44,.14],[.64,.52],[.84,.86],[1,1]];
    for (const [x, alpha] of stops) {
      gradient.addColorStop(x, 'rgba(' + rgb + ',' + alpha + ')');
    }
    for (let i = 0; i < count; i++) {
      const v = i / (count - 1) * 2 - 1;
      const taper = Math.pow(Math.max(0, 1 - v*v), .38);
      // A few of the rendered lines double as hit targets and sailing paths.
      const path = desktop.matches && i % 6 === 0 ? new Float32Array((steps + 1) * 2) : null;
      lines.push({ v, alpha: (.052 + .166 * taper) * (dark ? .8 : 1), path });
    }
    const paths = lines.filter(line => line.path).map(line => line.path);
    return { lines, steps, gradient, compact, paths };
  }

  // Every strand runs left to right. Interpolate between the same two
  // vertices that the canvas joins, including the mouse displacement.
  function surface(path, x) {
    let a = 0, b = waves.steps;
    while (b - a > 1) {
      const mid = (a + b) >> 1;
      if (path[2*mid] < x) a = mid;
      else b = mid;
    }
    const mix = (x - path[2*a]) / (path[2*b] - path[2*a]);
    return path[2*a+1] * (1 - mix) + path[2*b+1] * mix;
  }

  function play(event, now) {
    if (boat || !desktop.matches || reduced.matches || event.pointerType !== 'mouse' ||
        event.type !== 'pointermove' || event.buttons || !chooser.hidden || !waves) {
      stroke = null;
      return;
    }
    const {x, y} = pointer;
    if (!waves.paths.some(path => Math.abs(surface(path, x) - y) < 96)) return;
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
    boat = { start: time, direction, distance: Math.min(244, gutter + 6) };
    stroke = null;
  }

  function sail() {
    const progress = (time - boat.start) / 6;
    if (progress >= 1) { boat = null; return; }
    const { direction, distance } = boat;
    const inset = distance * (1 - progress) + 12;
    const x = direction > 0 ? width - inset : inset;
    const path = direction > 0 ? waves.paths.at(-1) : waves.paths[4];
    const water = x => Math.max(116, surface(path, x));
    const y = water(x);
    const slope = (water(x + 16) - water(x - 16)) / 32;
    const fade = clamp(progress * 8) * clamp((1 - progress) * 5);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(x, y);
    ctx.scale(direction, 1);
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

  function drawWaves(dt) {
    const { lines, steps, gradient, compact } = waves;
    const t = time * .21;
    const h = Math.min(height, Math.max(650, width * .78), 1030);
    const radius = Math.min(246, width * .39);
    const response = 1 - Math.exp(-dt * 7);
    ripple.strength += ((pointer.active ? 1 : 0) - ripple.strength) * response;
    if (ripple.strength < .005) {
      ripple.x = pointer.x;
      ripple.y = pointer.y;
    }
    ripple.x += (pointer.x - ripple.x) * response;
    ripple.y += (pointer.y - ripple.y) * response;
    const bend = ripple.strength * radius * .20;
    ctx.strokeStyle = gradient;
    ctx.lineWidth = compact ? .66 : .78;
    ctx.lineJoin = 'round';
    const phase = .14 * Math.sin(.87*t);
    const twist = .36 * Math.cos(.74*t);
    for (const {v, alpha, path} of lines) {
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const u = i / steps * 1.32 - .16;
        const sweep = 6.25*u - .82 + phase;
        const cross = 8.85*u + 2.12*v + twist;
        const x = width * (u + .082*v*Math.sin(5*u + .75*v + phase));
        const center = .50 + .25*Math.sin(sweep) + .076*Math.sin(10.65*u + .9 - phase);
        const fold = .215*v*Math.cos(cross - .70) + .068*Math.sin(12*u - 2.3*v + phase)
          + .13*v + .037*Math.cos(7*u + v*4 + t);
        let y = (center + fold) * h + Math.min(120, (height - h) * .41);
        if (compact) {
          const arc = .24*Math.sin(5.05*u + .31 + phase) + .055*Math.sin(8*u + .8 - phase);
          y = Math.min(height * .39, 356) + Math.min(width, 550) * (arc + .92*fold);
        }
        if (bend > .1 && Math.abs(x - ripple.x) < radius) {
          const dx = (x - ripple.x) / radius;
          const dy = (y - ripple.y) / radius;
          const q = Math.max(0, 1 - dx*dx - dy*dy);
          y += bend * q*q * Math.cos(6*(1-q) - t*1.7);
        }
        if (path) { path[2*i] = x; path[2*i+1] = y; }
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (boat) sail();
  }

  function layout() {
    stroke = boat = null;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(Math.max(devicePixelRatio || 1, 1.5), 2, 3500 / Math.max(width, height));
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (scene === 'mesh') buildMesh();
    if (scene === 'waves') waves = buildWaves();
    render(0);
    request();
  }
  function render(dt) {
    if (!width || !height || scene === 'plain') return;
    ctx.clearRect(0, 0, width, height);
    if (scene === 'mesh') drawMesh(dt);
    else drawWaves(dt);
  }

  function request() {
    if (!frame && motion && scene !== 'plain' && !document.hidden) frame = requestAnimationFrame(tick);
  }
  function tick(now) {
    frame = 0;
    if (!motion || document.hidden || scene === 'plain') { last = 0; return; }
    // Spend most of the frame budget on the short pointer response.
    if (!last || now - last >= (boat || now < settling ? 15 : 40)) {
      const dt = last ? Math.min(.05, (now - last) / 1000) : 0;
      last = now;
      time += dt;
      render(dt);
    }
    request();
  }
  function release() {
    stroke = null;
    pointer.active = false;
    settling = performance.now() + 850;
  }
  function follow(event) {
    if (!motion || scene === 'plain') return;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.active = true;
    const now = performance.now();
    settling = now + 600;
    if (scene === 'waves') play(event, now);
  }
  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = last = 0;
    release();
    if (boat) {
      boat = null;
      render(0);
    }
  }
  function sync() {
    canvas.classList.toggle('plain', scene === 'plain');
    toggle.disabled = scene === 'plain';
    toggle.setAttribute('aria-checked', String(motion && !toggle.disabled));
    styles.forEach(option => { option.checked = option.value === scene; });
  }
  function setMotion(on) {
    motion = on;
    sync();
    if (on) request();
    else stop();
  }
  function theme() {
    dark = root.dataset.theme === 'dark';
    if (width && scene === 'waves') waves = buildWaves();
    render(0);
  }

  document.getElementById('appearance').hidden = false;
  sync();
  chooser.addEventListener('change', event => {
    if (event.target.name !== 'scene') return;
    scene = event.target.value;
    try { localStorage.setItem('scene', scene); } catch {}
    stroke = boat = null;
    stop();
    ripple.strength = 0;
    sync();
    layout();
  });
  toggle.addEventListener('click', () => {
    preference = motion ? 'off' : 'on';
    try { localStorage.setItem('motion', preference); } catch {}
    setMotion(!motion);
  });
  desktop.addEventListener('change', layout);
  reduced.addEventListener('change', () => {
    stroke = boat = null;
    if (!preference) setMotion(!reduced.matches);
    render(0);
  });
  window.addEventListener('pointermove', follow, {passive:true});
  window.addEventListener('pointerdown', follow, {passive:true});
  window.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') release(); });
  window.addEventListener('pointercancel', release);
  document.documentElement.addEventListener('pointerleave', release);
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => document.hidden ? stop() : request());
  new MutationObserver(theme).observe(root, {attributes:true, attributeFilter:['data-theme']});
  new ResizeObserver(layout).observe(canvas);
  theme();
})();
