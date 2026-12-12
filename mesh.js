/* One fixed, full-viewport mesh. Only the points move between frames. */
(() => {
  const canvas = document.getElementById('mesh');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const toggle = document.getElementById('motion');
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pointer = { x: 0, y: 0, active: false };
  let preference;
  try { preference = localStorage.getItem('motion'); } catch {}
  let motion = preference == null ? !reduced.matches : preference === 'on';
  let width, height, points, faces, edges, spacing, dark;
  let frame = 0, last = 0, time = 0, settling = 0;
  const clamp = n => Math.max(0, Math.min(1, n));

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

  function layout() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(devicePixelRatio || 1, 2, 3800 / Math.max(width, height));
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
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
    render(0);
    request();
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
    p.focus += (force - p.focus) * (1 - Math.exp(-dt * 8));
  }

  function render(dt) {
    if (!points) return;
    ctx.clearRect(0, 0, width, height);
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

  function request() {
    if (!frame && motion && !document.hidden) frame = requestAnimationFrame(tick);
  }
  function tick(now) {
    frame = 0;
    if (!motion || document.hidden) { last = 0; return; }
    // Use a lower frame rate for the slow drift between interactions.
    if (!last || now - last >= (now < settling ? 15 : 40)) {
      const dt = Math.min(.05, (now - last) / 1000);
      last = now;
      time += dt;
      render(dt);
    }
    request();
  }
  function release() {
    pointer.active = false;
    settling = performance.now() + 850;
  }
  function follow(event) {
    if (!motion) return;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.active = true;
    settling = performance.now() + 600;
  }
  function setMotion(on) {
    motion = on;
    toggle.setAttribute('aria-checked', String(motion));
    if (on) request();
    else {
      release();
      if (frame) cancelAnimationFrame(frame);
      frame = last = 0;
      layout();
    }
  }
  function theme() {
    dark = root.dataset.theme === 'dark';
    render(0);
  }

  toggle.hidden = false;
  toggle.setAttribute('aria-checked', String(motion));
  toggle.addEventListener('click', () => {
    preference = motion ? 'off' : 'on';
    try { localStorage.setItem('motion', preference); } catch {}
    setMotion(!motion);
  });
  reduced.addEventListener('change', () => { if (!preference) setMotion(!reduced.matches); });
  window.addEventListener('pointermove', follow, {passive:true});
  window.addEventListener('pointerdown', follow, {passive:true});
  window.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') release(); });
  window.addEventListener('pointercancel', release);
  document.documentElement.addEventListener('pointerleave', release);
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => { release(); request(); });
  new MutationObserver(theme).observe(root, {attributes:true, attributeFilter:['data-theme']});
  new ResizeObserver(layout).observe(canvas);
  theme();
})();
