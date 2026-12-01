// Pastel Planet Flyers — procedural 3D models (bridges, spaceport, stations, pads, trees, rocks, rings)
(function () {
  'use strict';
  const S = window.PPF_SIM;
  const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

  function Builder() { return { p: [], n: [], c: [], i: [] }; }
  function vtx(b, p, n, c) { b.p.push(p[0], p[1], p[2]); b.n.push(n[0], n[1], n[2]); b.c.push(c[0], c[1], c[2]); return b.p.length / 3 - 1; }
  const P = (b, i) => [b.p[i * 3], b.p[i * 3 + 1], b.p[i * 3 + 2]];
  const N = (b, i) => [b.n[i * 3], b.n[i * 3 + 1], b.n[i * 3 + 2]];
  // triangles are always wound counter-clockwise when seen from outside (checked against the normals)
  function tri(b, a, c, d) {
    const pa = P(b, a), pc = P(b, c), pd = P(b, d);
    const f = cross(sub(pc, pa), sub(pd, pa)); const n = add(add(N(b, a), N(b, c)), N(b, d));
    if (dot(f, n) < 0) b.i.push(a, d, c); else b.i.push(a, c, d);
  }
  function quad(b, p0, p1, p2, p3, n, col) { const a = vtx(b, p0, n, col), c = vtx(b, p1, n, col), d = vtx(b, p2, n, col), e = vtx(b, p3, n, col); tri(b, a, c, d); tri(b, a, d, e); }
  // oriented box: centre + three half-extent axis vectors
  function box(b, c, ax, ay, az, col) {
    for (const [u, v, w] of [[ax, ay, az], [ay, az, ax], [az, ax, ay]]) for (const sg of [1, -1]) {
      const fc = add(c, mul(u, sg)), n = norm(mul(u, sg));
      quad(b, add(sub(fc, v), mul(w, -1)), add(add(fc, v), mul(w, -1)), add(add(fc, v), w), add(sub(fc, v), w), n, col);
    }
  }
  function ellipsoid(b, c, rx, ry, rz, col, seg, rings) {
    seg = seg || 9; rings = rings || 6; const base = b.p.length / 3;
    for (let j = 0; j <= rings; j++) { const th = j / rings * Math.PI; for (let i = 0; i <= seg; i++) { const ph = i / seg * Math.PI * 2;
      const n = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)]; vtx(b, [c[0] + n[0] * rx, c[1] + n[1] * ry, c[2] + n[2] * rz], n, col); } }
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = base + j * (seg + 1) + i, d = a + seg + 1; tri(b, a, d, a + 1); tri(b, a + 1, d, d + 1); }
  }
  function cylinder(b, c, r, h, col, seg, rTop, capCol) {
    seg = seg || 14; rTop = rTop == null ? r : rTop; const base = b.p.length / 3;
    for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, cs = Math.cos(a), sn = Math.sin(a); const n = norm([cs * h, r - rTop, sn * h]);
      vtx(b, [c[0] + cs * r, c[1], c[2] + sn * r], n, col); vtx(b, [c[0] + cs * rTop, c[1] + h, c[2] + sn * rTop], n, col); }
    for (let i = 0; i < seg; i++) { const a = base + i * 2; tri(b, a, a + 1, a + 2); tri(b, a + 2, a + 1, a + 3); }
    const top = vtx(b, [c[0], c[1] + h, c[2]], [0, 1, 0], capCol || col); const tb = b.p.length / 3;
    for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; vtx(b, [c[0] + Math.cos(a) * rTop, c[1] + h, c[2] + Math.sin(a) * rTop], [0, 1, 0], capCol || col); }
    for (let i = 0; i < seg; i++) tri(b, top, tb + i, tb + i + 1);
  }
  // torus around axis w, in the plane of u,v
  function torus(b, c, u, v, R, r, col, su, sv) {
    su = su || 28; sv = sv || 8; const w = cross(u, v); const base = b.p.length / 3;
    for (let i = 0; i <= su; i++) { const a = i / su * Math.PI * 2; const dir = add(mul(u, Math.cos(a)), mul(v, Math.sin(a)));
      for (let j = 0; j <= sv; j++) { const t = j / sv * Math.PI * 2; const n = add(mul(dir, Math.cos(t)), mul(w, Math.sin(t)));
        vtx(b, add(c, add(mul(dir, R), mul(n, r))), n, col); } }
    for (let i = 0; i < su; i++) for (let j = 0; j < sv; j++) { const a = base + i * (sv + 1) + j, d = a + sv + 1; tri(b, a, d, a + 1); tri(b, a + 1, d, d + 1); }
  }

  // ---------------- models ----------------
  const COL = { deck: hex('#f3a99b'), deckSide: hex('#e8928a'), rail: hex('#fde8e0'), white: hex('#f8f4fd'), lav: hex('#c9b8f5'), lavL: hex('#ddd2fb'), yellow: hex('#ffe17a'),
    cyan: hex('#9fe6f7'), peach: hex('#ffd7b0'), arm: hex('#efe9fb'), trunk: hex('#b07a6c'), pink: hex('#f69cd1'), pink2: hex('#f8afdb'), pink3: hex('#ee8cc6'), rock: hex('#c4b4ee'),
    rock2: hex('#b4a2e6'), flag: hex('#ffe58f'), dome: hex('#c4b4f2'), house: hex('#fdeff5'), ball: hex('#ff9ad2') };

  function bridge(b, br) {
    const L = br.len, Wd = br.w, rise = br.rise, th = 16, n = 12;
    const gy = Math.max(S.groundAt(br.x - L / 2, br.z), S.groundAt(br.x + L / 2, br.z), 12);
    const pt = (t) => [br.x + t * L / 2, gy + rise * (1 - t * t), br.z];
    for (let k = 0; k < n; k++) {
      const t0 = -1 + 2 * k / n, t1 = -1 + 2 * (k + 1) / n, a = pt(t0), c = pt(t1); const mid = mul(add(a, c), 0.5);
      const tang = sub(c, a); const half = mul(tang, 0.5 * 1.04); const up = mul(norm([-tang[1], tang[0], 0]), th / 2);
      box(b, mid, half, up, [0, 0, Wd / 2], COL.deck);
      for (const sg of [-1, 1]) {
        box(b, add(mid, [0, th / 2 + 13, sg * (Wd / 2 - 4)]), half, [0, 3.5, 0], [0, 0, 4], COL.rail);
        if (k % 2 === 0) box(b, add(a, [0, th / 2 + 8, sg * (Wd / 2 - 4)]), [4, 0, 0], [0, 10, 0], [0, 0, 4], COL.rail);
      }
    }
    for (const sg of [-1, 1]) box(b, [br.x + sg * L / 2, gy - 4, br.z], [26, 0, 0], [0, 14, 0], [0, 0, Wd / 2 + 6], COL.deckSide);
  }
  function pad(b, p, h) {
    const y = p.y;
    cylinder(b, [p.x, y - 6, p.z], p.r, h + 6, COL.white, 28, p.r * 0.97, COL.white);
    cylinder(b, [p.x, y + h, p.z], p.r * 0.84, 1.5, COL.peach, 28, p.r * 0.84, COL.peach);
    torus(b, [p.x, y + h + 1.2, p.z], [1, 0, 0], [0, 0, 1], p.r * 0.6, 3, COL.white, 32, 5);
  }
  function spaceport(b, sp, pads) {
    const y = S.groundAt(sp.x, sp.z);
    cylinder(b, [sp.x, y - 6, sp.z], 330, 20, COL.white, 36, 320);
    cylinder(b, [sp.x, y + 12, sp.z], 280, 40, COL.lav, 36, 262, COL.lavL);
    cylinder(b, [sp.x, y + 24, sp.z], 284, 12, COL.yellow, 36);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.3; box(b, [sp.x + Math.cos(a) * 270, y + 34, sp.z + Math.sin(a) * 270], [Math.cos(a) * 18, 0, Math.sin(a) * 18], [0, 12, 0], [-Math.sin(a) * 34, 0, Math.cos(a) * 34], COL.cyan); }
    ellipsoid(b, [sp.x, y + 50, sp.z], 200, 118, 200, COL.lavL, 20, 10);
    ellipsoid(b, [sp.x, y + 166, sp.z], 46, 22, 46, COL.white, 12, 6);
    cylinder(b, [sp.x, y + 180, sp.z], 5, 60, COL.white, 6);
    ellipsoid(b, [sp.x, y + 244, sp.z], 15, 15, 15, COL.ball, 10, 6);
    for (const p of pads) {
      const dx = p.x - sp.x, dz = p.z - sp.z, d = Math.hypot(dx, dz), ux = dx / d, uz = dz / d;
      const a0 = 300, a1 = d - p.r * 0.95, mid = (a0 + a1) / 2, half = (a1 - a0) / 2;
      box(b, [sp.x + ux * mid, y + 6, sp.z + uz * mid], [ux * half, 0, uz * half], [0, 7, 0], [-uz * 38, 0, ux * 38], COL.arm);
      pad(b, p, 10);
    }
  }
  function station(b, p) {
    const x = p.x + p.r + 70, z = p.z - 40, y = S.groundAt(x, z);
    box(b, [x, y + 22, z], [55, 0, 0], [0, 28, 0], [0, 0, 45], COL.house);
    ellipsoid(b, [x, y + 50, z], 46, 42, 40, COL.dome, 12, 6);
    for (const sg of [-1, 1]) ellipsoid(b, [x + sg * 26, y + 26, z + 45], 11, 11, 3, COL.cyan, 10, 5);
    cylinder(b, [x, y + 88, z], 2.5, 42, COL.white, 6);
    box(b, [x + 16, y + 122, z], [14, 0, 0], [0, 8, 0], [0, 0, 1.5], COL.flag);
    pad(b, p, 10);
  }
  let TS = 12, TR = 8;
  function tree(b, x, z, s, v) {
    const y = S.groundAt(x, z);
    const cols = [COL.pink, COL.pink2, COL.pink3];
    cylinder(b, [x, y - 4, z], 15 * s, 78 * s, COL.trunk, 7, 11 * s);
    const c0 = cols[v % 3], c1 = cols[(v + 1) % 3];
    ellipsoid(b, [x, y + 118 * s, z], 70 * s, 58 * s, 68 * s, c0, TS, TR);
    const a = v * 1.7;
    ellipsoid(b, [x + Math.cos(a) * 56 * s, y + 96 * s, z + Math.sin(a) * 50 * s], 48 * s, 42 * s, 48 * s, c1, TS - 2, TR - 1);
    ellipsoid(b, [x - Math.cos(a + 0.6) * 52 * s, y + 100 * s, z - Math.sin(a + 0.6) * 52 * s], 46 * s, 40 * s, 46 * s, c0, TS - 2, TR - 1);
    ellipsoid(b, [x + 8 * s, y + 166 * s, z - 6 * s], 42 * s, 34 * s, 42 * s, c1, TS - 2, TR - 1);
  }
  function rock(b, x, z, r, v) {
    const y = S.groundAt(x, z) - 4;
    ellipsoid(b, [x, y + r * 0.35, z], r, r * 0.75, r * 0.85, COL.rock, 8, 5);
    ellipsoid(b, [x + r * 0.8, y + r * 0.2, z + r * 0.3 * (v ? 1 : -1)], r * 0.6, r * 0.5, r * 0.55, COL.rock2, 7, 4);
  }
  // place a decoded model (from PPF_ASSETS): base at y, scaled sy vertically and sxz horizontally, rotated about Y
  function placeMesh(b, m, x, y, z, sy, sxz, ang) {
    const cs = Math.cos(ang), sn = Math.sin(ang), base = b.p.length / 3;
    for (let i = 0; i < m.np; i++) {
      const px = m.p[i * 3] * sxz, py = (m.p[i * 3 + 1] - m.min[1]) * sy, pz = m.p[i * 3 + 2] * sxz;
      let nx = m.n[i * 3] / sxz, ny = m.n[i * 3 + 1] / sy, nz = m.n[i * 3 + 2] / sxz; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      b.p.push(x + px * cs - pz * sn, y + py, z + px * sn + pz * cs); b.n.push(nx * cs - nz * sn, ny, nx * sn + nz * cs); b.c.push(m.c[i * 3], m.c[i * 3 + 1], m.c[i * 3 + 2]);
    }
    for (let t = 0; t < m.idx.length; t += 3) tri(b, base + m.idx[t], base + m.idx[t + 1], base + m.idx[t + 2]);
  }
  const halfW = (m) => Math.max(-m.min[0], m.max[0], -m.min[2], m.max[2]) || 1, height = (m) => (m.max[1] - m.min[1]) || 1;
  const hash = (a, b) => { const h = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return h - Math.floor(h); };
  function glbTree(b, G, x, z, s, v) {
    const r = hash(x, z), pine = G.pine.length && (!G.tree.length || r < 0.36);
    const list = pine ? G.pine : G.tree, m = list[Math.floor(hash(z, x) * list.length) % list.length];
    const sy = (pine ? 235 : 215) * s / height(m), sxz = Math.min(sy * 2.4, Math.max(sy, (pine ? 64 : 80) * s / halfW(m)));
    placeMesh(b, m, x, S.groundAt(x, z) - 4, z, sy, sxz, hash(x + 1, z) * 6.283);
  }
  function glbProp(b, m, x, z, size, ang) { const k = size / Math.max(height(m), halfW(m) * 1.2); placeMesh(b, m, x, S.groundAt(x, z) - 2, z, k, k, ang); }
  // low-poly 3D daisy: stem, scalloped petal disc, domed centre
  const FL = { stem: hex('#8fd3a2'), petal: hex('#fffaf6'), petalB: hex('#ffe9f3'), ctr: hex('#ffd45e'), yel: hex('#ffe27a'), yelC: hex('#ffad6b') };
  function daisy(b, x, z, R, kind, v) {
    const y = S.groundAt(x, z) - 2, h = R * 0.7 + 8, yellow = kind === 'yellow';
    const pc = yellow ? FL.yel : (v % 5 === 0 ? FL.petalB : FL.petal), cc = yellow ? FL.yelC : FL.ctr;
    cylinder(b, [x, y, z], Math.max(1.6, R * 0.06), h, FL.stem, 4);
    const cy = y + h, N = yellow ? 10 : 14, a0 = v * 0.7;
    for (const [dy, ny] of [[2.2, 1], [-1.2, -1]]) {
      const c = vtx(b, [x, cy + dy + (ny > 0 ? R * 0.05 : 0), z], [0, ny, 0], pc), ring = [];
      for (let i = 0; i < N; i++) { const a = a0 + i / N * Math.PI * 2, r = i % 2 ? R * 0.58 : R; ring.push(vtx(b, [x + Math.cos(a) * r, cy + dy, z + Math.sin(a) * r], [0, ny, 0], pc)); }
      for (let i = 0; i < N; i++) tri(b, c, ring[i], ring[(i + 1) % N]);
    }
    ellipsoid(b, [x, cy + 3, z], R * 0.32, R * 0.2, R * 0.32, cc, 7, 3);
  }
  function bushProc(b, x, z, r, v) {
    const y = S.groundAt(x, z) - 3, cols = [COL.pink, COL.pink2, COL.pink3];
    ellipsoid(b, [x, y + r * 0.45, z], r, r * 0.7, r, cols[v % 3], 8, 5);
    ellipsoid(b, [x + r * 0.6, y + r * 0.35, z + r * 0.2], r * 0.6, r * 0.5, r * 0.6, cols[(v + 1) % 3], 7, 4);
  }
  function ringMesh() { const b = Builder(); torus(b, [0, 0, 0], [1, 0, 0], [0, 1, 0], 70, 7, [1, 1, 1], 40, 9); return b; }

  // build static scene into spatial chunks (keeps each under 65k vertices)
  // ---------------------------------------------------------------- scene
  // Structures are merged into chunks; the user's 3D assets are placed as instances (one GPU copy per model).
  function buildScene(DATA, trees, opts) {
    const CELL = 2000, n = 8, chunks = [], fp = []; TS = opts.mobile ? 9 : 12; TR = opts.mobile ? 6 : 8;
    const get = (x, z, kind) => { const gx = Math.max(0, Math.min(n - 1, Math.floor(x / CELL))), gz = Math.max(0, Math.min(n - 1, Math.floor(z / CELL)));
      const key = kind + gx + '_' + gz; let c = chunks.find((q) => q.key === key);
      if (!c || c.b.p.length / 3 > 52000) { c = { key: key + (c ? '+' : ''), kind, x: (gx + 0.5) * CELL, z: (gz + 0.5) * CELL, b: Builder() }; chunks.push(c); }
      return c.b; };
    const sp = DATA.spaceport, hub = DATA.pads.filter((p) => p.hub), other = DATA.pads.filter((p) => !p.hub);
    spaceport(get(sp.x, sp.z, 'big'), sp, hub); fp.push([sp.x, sp.z, 330, 0.35]);
    for (const p of other) { if (p.painted) pad(get(p.x, p.z, 'big'), p, 10); else station(get(p.x, p.z, 'big'), p); fp.push([p.x, p.z, p.r + 25, 0.3]); }
    for (const br of DATA.bridges) bridge(get(br.x, br.z, 'big'), br);
    const G = opts.glb, PR = window.PPF_PROPS;
    if (!G) {
      // until the models arrive: simple stand-ins so the world is never empty
      DATA.rocks.forEach((r, i) => { const rr = Math.min(70, Math.max(24, r[2])); rock(get(r[0], r[1], 'rock'), r[0], r[1], rr, i % 2); fp.push([r[0], r[1], rr * 1.3, 0.4]); });
      for (const t of trees) { tree(get(t.x, t.z, 'tree'), t.x, t.z, t.s, t.v); fp.push([t.x, t.z, 80 * t.s, 0.45]); }
      return { chunks: chunks.filter((c) => c.b.i.length), inst: [], footprints: fp };
    }
    const WS = 50;                       // world units per model unit, the same for every asset so proportions hold
    const sets = new Map();
    const setFor = (m, cat) => { if (!sets.has(m)) sets.set(m, { mesh: m, cat, items: [], outline: cat !== 'grass', cast: !(cat === 'flower' || cat === 'grass'),
      dist: cat === 'flower' ? (opts.mobile ? 1700 : 2600) : cat === 'grass' ? (opts.mobile ? 1400 : 2200) : cat === 'bush' ? 4200 : cat === 'rock' ? 6500 : cat === 'beach' || cat === 'camp' ? 6000 : 7000 }); return sets.get(m); };
    const ground = (x, z, r) => { let g = S.groundAt(x, z); if (r > 0) for (let a = 0; a < 4; a++) { const an = a * 1.5708 + 0.4; g = Math.min(g, S.groundAt(x + Math.cos(an) * r, z + Math.sin(an) * r)); } return g; };
    // place one asset: grounded on its lowest footprint point, sunk a touch so nothing floats on slopes
    const place = (m, cat, x, z, k, yaw, o) => {
      o = o || {}; const hw = halfW(m) * k, hgt = height(m) * k;
      const gc = S.groundAt(x, z); if (!o.water && gc < (o.minGround == null ? 3 : o.minGround)) return false;
      let y = o.y != null ? o.y : ground(x, z, hw * 0.5) - Math.min(6, hgt * 0.03);
      if (o.water) y = o.y != null ? o.y : Math.max(gc, 0) - 4;
      const L = setFor(m, cat).items; L.push(x, y - m.min[1] * k, z, yaw, k, k);
      if (o.ao !== 0 && !o.water) fp.push([x, z, hw * (o.aoR || 1.15), o.ao || 0.42]);
      return true; };
    const pick = (list, h) => list[Math.floor(h * list.length) % list.length];
    const rr = (a, b, h) => a + (b - a) * h;
    // --- trees: forests where the map has them; pines take over on higher ground
    const broad = G.tree || [], pines = G.pine || [], KN = G.kenney || {}, KT = G.kits || {};
    const byName = (list, names) => (list || []).filter((m) => names.includes(m.name));
    const SVT = byName(KT.survival, ['tree', 'tree-autumn', 'tree-autumn-tall', 'tree-tall']);
    trees.forEach((t) => { const h1 = hash(t.x, t.z), h2 = hash(t.z, t.x), gh = S.groundAt(t.x, t.z);
      const usePine = pines.length && (!broad.length || h1 < (gh > 260 ? 0.75 : 0.3));
      const hk = hash(t.x + 11, t.z - 5), useK = KN.pine && KN.pine.length && hk < 0.25, useS = SVT.length && hk >= 0.25 && hk < 0.45;
      const m = useK ? pick(KN.pine, h2) : useS ? pick(SVT, h2) : pick(usePine ? pines : broad, h2), k = WS * t.s * rr(0.88, 1.12, hash(t.x + 3, t.z));
      place(m, 'tree', t.x, t.z, k, h1 * 6.283, { aoR: 1.2, ao: 0.5 });
      // undergrowth: a few bushes and grass at forest edges
      if (G.bush && G.bush.length && h1 > 0.55) { const a = h2 * 6.283, d = rr(90, 190, h1), bx = t.x + Math.cos(a) * d, bz = t.z + Math.sin(a) * d;
        place(pick(G.bush, hash(bx, bz)), 'bush', bx, bz, WS * rr(0.85, 1.15, h2), a); }
    });
    // --- rocks (all the boulders from the map)
    const rockList = DATA.rocks.concat(PR ? PR.rocks : []);
    const rockPool = (G.rock || []).concat(KN.rock || [], byName(KT.survival, ['rock-a', 'rock-b', 'rock-c']), byName(KT.town, ['rock-large', 'rock-wide']));
    if (rockPool.length) rockList.forEach((r, i) => { const m = rockPool[Math.floor(hash(r[0] + 2, r[1]) * rockPool.length) % rockPool.length], rad = Math.min(85, Math.max(24, r[2])), k = Math.max(WS * 0.6, Math.min(WS * 2.2, rad * 1.2 / halfW(m)));
      place(m, 'rock', r[0], r[1], k, hash(r[0], r[1]) * 6.283, { ao: 0.5, aoR: 1.25 }); });
    if (PR) {
      // --- shrubs
      const bushPool = (G.bush || []).concat(KN.bush || [], KN.bush || []);
      if (bushPool.length) PR.bushes.forEach((r, i) => place(bushPool[i % bushPool.length], 'bush', r[0], r[1], WS * rr(0.9, 1.25, hash(r[0], r[1])), hash(r[1], r[0]) * 6.283));
      // --- flower patches and meadows (the map's flower fields, rebuilt with your flower models)
      const fl = G.flower || [], patch = fl.filter((m) => halfW(m) > 0.3), single = fl.filter((m) => halfW(m) <= 0.3);
      PR.flowers.forEach((f, i) => { if (opts.mobile && i % 2) return; const [x, z] = f, h1 = hash(x, z), h2 = hash(z + 1, x);
        if (patch.length && (h1 < 0.38 || !single.length)) place(pick(patch, h2), 'flower', x, z, WS * rr(0.6, 0.8, h1), h2 * 6.283, { ao: 0.18, aoR: 0.9 });
        else if (single.length) for (let q = 0; q < 3; q++) { const a = (h2 + q * 0.33) * 6.283, d = 10 + 18 * hash(x + q, z); place(pick(single, hash(z + q, x)), 'flower', x + Math.cos(a) * d, z + Math.sin(a) * d, WS * rr(0.55, 0.8, hash(x, z + q)), a * 2, { ao: 0.12, aoR: 0.8 }); }
        // grass tufts between the flowers
        if (G.grass && G.grass.length && h2 > 0.35) { const a = h1 * 6.283, d = 40 + 70 * h2; place(pick(G.grass, hash(x + 7, z)), 'grass', x + Math.cos(a) * d, z + Math.sin(a) * d, WS * rr(0.55, 0.75, h2), a, { ao: 0.1, aoR: 0.8 }); }
      });
      // --- coasts: palms, umbrellas, chairs, docks, boats, huts, buoys
      const B = G.beach || [], by = (re) => B.filter((m) => re.test(m.name));
      const pools = { umbrella: by(/umbrella/), chair: by(/beach-chair/), dock: by(/dock/), boat: by(/boat|sailboat|raft/), hut: by(/cabin|shop|life-guard|picnic/), buoy: by(/^buoy/) };
      (PR.beach || []).forEach((e, i) => { const [x, z, cat, seed, yaw, sc] = e; if (opts.mobile && (cat === 'chair' || cat === 'buoy') && i % 2) return;
        if (cat === 'palm') { if (G.palm && G.palm.length) place(G.palm[seed % G.palm.length], 'tree', x, z, WS * 1.15 * sc, yaw, { minGround: 1, ao: 0.4 }); return; }
        const pool = pools[cat]; if (!pool || !pool.length) return; const m = pool[seed % pool.length];
        if (cat === 'dock') { const k = WS; place(m, 'beach', x, z, k, yaw, { water: true, y: 14 - height(m) * k }); return; }
        if (cat === 'boat' || cat === 'buoy') { place(m, 'beach', x, z, WS, yaw, { water: true }); return; }
        place(m, 'beach', x, z, WS, yaw, { minGround: 1, ao: 0.4 }); });
    }

    // --- Kenney Mini Forest camps: a tent, a little hut, a lookout deck, fences, a flag and an archery target beside each outpost
    if (KN.camp && KN.camp.length) {
      const K = {}; for (const m of KN.camp.concat(KN.rock || [])) K[m.name.replace('kenney-', '')] = m;
      const flatAt = (x, z, r) => { let lo = 1e9, hi = -1e9; for (let a = 0; a < 8; a++) { const g = S.groundAt(x + Math.cos(a * 0.785) * r, z + Math.sin(a * 0.785) * r); lo = Math.min(lo, g); hi = Math.max(hi, g); } return { lo, hi }; };
      const sites = [];
      for (const p of DATA.pads) { if (p.hub) continue;
        let best = null;
        for (let i = 0; i < 12; i++) { const a = i * 0.5236 + hash(p.x, p.z), d = p.r + 330; const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; const f = flatAt(x, z, 230);
          if (f.lo < 8) continue; const sc = f.hi - f.lo; if (!best || sc < best.sc) best = { x, z, a, sc }; }
        if (best && best.sc < 70) sites.push(best); }
      const C = 100; // camp scale: one Kenney tile = 100 world units
      sites.forEach((st, si) => {
        const yaw = st.a + Math.PI, c = Math.cos(yaw), s2 = Math.sin(yaw);
        const at = (lx, lz) => [st.x + (lx * c - lz * s2) * C, st.z + (lx * s2 + lz * c) * C];
        const put = (name, lx, lz, ry, o) => { const m = K[name]; if (!m) return null; const [x, z] = at(lx, lz); place(m, 'camp', x, z, WS, yaw + (ry || 0), o); return [x, z]; };
        put('patch-dirt', 0, 0, 0, { ao: 0 }); put('patch-dirt', 1.6, 0.4, 0.6, { ao: 0 });
        put('tent', 0, 0, 0);
        const hp = put('building-structure', 2.1, -0.4, 0);
        if (hp && K['building-roof']) { const g = ground(hp[0], hp[1], 90) - 2; place(K['building-roof'], 'camp', hp[0], hp[1], WS, yaw, { y: g + 2.0 * WS, ao: 0 }); }
        put('platform', -2.0, 1.1, 0.3); put('ladder', -2.0, 1.75, 0.3);
        put('flag', 0.9, 1.4, 0); put('target', -1.3, -1.9, 0.2); put('character-archer', -0.6, -0.6, Math.PI + 0.2);
        for (let f = 0; f < 4; f++) { const a = -0.7 + f * 0.45; put('fence', Math.cos(a) * 3.3, Math.sin(a) * 3.3, a + Math.PI / 2); }
        if (KN.rock) { put('stones', -2.7, -1.2, 1.1); }
        if (KN.pine) for (let t = 0; t < 4; t++) { const a = 2.2 + t * 0.6 + hash(st.x, t), d = 3.6 + hash(t, st.z) * 1.2; const [x, z] = at(Math.cos(a) * d, Math.sin(a) * d); place(KN.pine[t % KN.pine.length], 'tree', x, z, WS * rr(0.9, 1.15, hash(x, z)), hash(z, x) * 6.283, { aoR: 1.2, ao: 0.5 }); }
      });
    }

    // ---- Kenney Fantasy Town villages and Survival Kit campsites, on flat open ground away from pads and race rings
    if (KT.town || KT.survival) {
      const T = {}, SV = {}; for (const m of KT.town || []) T[m.name] = m; for (const m of KT.survival || []) SV[m.name] = m;
      const flat = (x, z, r) => { let lo = 1e9, hi = -1e9; for (let i = 0; i < 12; i++) { const a = i * 0.5236; for (const f of [0.5, 1]) { const g = S.groundAt(x + Math.cos(a) * r * f, z + Math.sin(a) * r * f); lo = Math.min(lo, g); hi = Math.max(hi, g); } } const gc = S.groundAt(x, z); return { lo: Math.min(lo, gc), hi: Math.max(hi, gc) }; };
      const rings = []; for (const k in DATA.routes) for (const r of DATA.routes[k].rings) rings.push(r);
      const busy = [[DATA.spaceport.x, DATA.spaceport.z, 1300]].concat(DATA.pads.map((p) => [p.x, p.z, p.r + 450]), rings.map((r) => [r[0], r[1], 520]));
      const used = [];
      const free = (x, z, r) => busy.every((b) => Math.hypot(b[0] - x, b[1] - z) > b[2] + r) && used.every((u) => Math.hypot(u[0] - x, u[1] - z) > u[2] + r);
      const findSites = (n, r, maxRange, gmin, gmax, gap) => { const cand = [];
        for (let z = 600; z < 15400; z += 260) for (let x = 600; x < 15400; x += 260) { const f = flat(x, z, r); if (f.lo < gmin || f.hi > gmax || f.hi - f.lo > maxRange) continue; cand.push([x, z, f.hi - f.lo + hash(x, z) * 8]); }
        cand.sort((a, b) => a[2] - b[2]); const out = [];
        for (const c of cand) { if (out.length >= n) break; if (!free(c[0], c[1], r)) continue; if (out.some((o) => Math.hypot(o[0] - c[0], o[1] - c[1]) < gap)) continue; out.push(c); used.push([c[0], c[1], r]); }
        return out; };
      const TL = 90; // one town tile in world units
      if (KT.town) findSites(3, 420, 95, 12, 420, 3000).forEach((v, vi) => {
        const [cx, cz] = v, gv = ground(cx, cz, 0);
        const P = (name, x, z, yaw, o) => T[name] && place(T[name], 'camp', x, z, WS, yaw, o);
        P('fountain-round-detail', cx, cz, 0, { ao: 0.3 });
        for (let r = 0; r < 4; r++) { const a = r * Math.PI / 2 + 0.3; for (let t = 1.6; t < 3.7; t += 1) P('road', cx + Math.cos(a) * t * TL, cz + Math.sin(a) * t * TL, a, { ao: 0 }); }
        const nH = 8;
        for (let i = 0; i < nH; i++) {
          const a = i / nH * Math.PI * 2 + 0.3 + Math.PI / nH, R = (4.3 + hash(cx + i, cz) * 0.6) * TL, hx = cx + Math.cos(a) * R, hz = cz + Math.sin(a) * R;
          const Y = Math.atan2(-Math.sin(a), -Math.cos(a)), wood = hash(hx, hz) < 0.45, two = hash(hz, hx) < 0.5, g0 = ground(hx, hz, TL * 0.6) - 3;
          const W = (base) => wood ? base.replace('wall', 'wall-wood') : base;
          const sides = [W('wall-door'), W(hash(i, cz) < 0.5 ? 'wall-window-shutters' : 'wall-window-glass'), W('wall-window-round'), W('wall-window-shutters')];
          sides.forEach((nm, k) => P(nm, hx, hz, Y + k * Math.PI / 2, { y: g0, ao: k === 0 ? 0.5 : 0 }));
          let top = g0 + TL;
          if (two) { ['wall-wood-window-shutters', 'wall-wood-window-glass', 'wall-wood-window-shutters', 'wall-wood'].forEach((nm, k) => P(nm, hx, hz, Y + k * Math.PI / 2, { y: top, ao: 0 })); top += TL; }
          P(two ? 'roof-point' : 'roof-high-point', hx, hz, Y, { y: top - 1, ao: 0 });
          if (hash(hx + 3, hz) < 0.5) P('chimney', hx, hz, Y + Math.PI, { y: top - 4, ao: 0 });
          if (hash(hx, hz + 5) < 0.4) P(hash(i, 1) < 0.5 ? 'banner-red' : 'banner-green', hx, hz, Y + Math.PI / 2, { y: g0, ao: 0 });
          // garden: hedge or lantern beside each house
          const sx = hx + Math.cos(a + 1.5708) * TL * 0.95, sz = hz + Math.sin(a + 1.5708) * TL * 0.95;
          if (i % 2) P('lantern', sx, sz, 0, { ao: 0.2 }); else P(hash(sx, sz) < 0.5 ? 'hedge' : 'hedge-large', sx, sz, Y, { ao: 0.2 });
        }
        // market by the fountain
        [['stall-red', 1.7, 0.6], ['stall-green', -1.6, -0.9], ['stall-bench', 0.4, 1.9], ['cart', -1.2, 1.5], ['lantern', 1.3, -1.4], ['lantern', -0.3, -1.9]].forEach(([nm, lx, lz], k) =>
          P(nm, cx + lx * TL, cz + lz * TL, Math.atan2(-lz, -lx) + (nm === 'cart' ? 1.2 : 0), { ao: 0.3 }));
        // trees and rocks around the edge of the village
        const trees = ['tree', 'tree-crooked', 'tree-high', 'tree-high-round', 'tree-high-crooked'];
        for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2 + hash(k, cx) * 0.4, R = (6.2 + hash(cz, k) * 1.8) * TL; P(trees[k % trees.length], cx + Math.cos(a) * R, cz + Math.sin(a) * R, hash(k, cz) * 6.28, { aoR: 1.2, ao: 0.45 }); }
        for (let k = 0; k < 6; k++) { const a = k * 1.05 + 0.5, R = 5.3 * TL; P('fence', cx + Math.cos(a) * R, cz + Math.sin(a) * R, a, { ao: 0 }); }
      });
      if (KT.survival) findSites(10, 230, 45, 10, 700, 1400).forEach((v) => {
        const [cx, cz] = v, yaw0 = hash(cx, cz) * 6.283, c = Math.cos(yaw0), s2 = Math.sin(yaw0), U = 120; // survival tile scale
        const P = (name, lx, lz, ry, o) => { const m = SV[name]; if (!m) return; place(m, 'camp', cx + (lx * c - lz * s2) * U, cz + (lx * s2 + lz * c) * U, WS, yaw0 + (ry || 0), o); };
        P('campfire-pit', 0, 0, 0, { ao: 0.4 }); P('campfire-stand', 0, 0, 0.4, { ao: 0 });
        P('tent-canvas', 0.9, -0.3, -1.9); P('tent', -0.8, -0.7, 2.2);
        P('bedroll', 0.45, 0.55, 0.9, { ao: 0 }); P('bedroll-packed', -0.5, 0.5, -0.6, { ao: 0 });
        P('tree-log', 0, 0.75, 1.5708, { ao: 0.2 }); P('tree-log-small', 0.7, 0.4, 0.5, { ao: 0.2 });
        P('barrel', -1.1, 0.3, 0); P('barrel-open', -1.25, 0.05, 0.6); P('box-large', 1.2, 0.6, 0.3); P('chest', -0.2, -1.05, 0);
        P('workbench', 1.4, -0.9, -0.7); P('signpost', 0.2, 1.5, 0.2); P('resource-wood', -1.0, 1.0, 0.8, { ao: 0 }); P('resource-stone', 1.5, 0.1, 0, { ao: 0 }); P('bucket', -0.9, -0.1, 0, { ao: 0 });
        ['tree-autumn', 'tree-autumn-tall', 'tree-tall', 'tree'].forEach((nm, k) => { const a = k * 1.6 + 0.8, d = 2.2 + hash(k, cx) * 0.7; P(nm, Math.cos(a) * d, Math.sin(a) * d, hash(cz, k) * 6.28, { aoR: 1.2, ao: 0.45 }); });
      });
    }
    // --- log piles by the outposts
    if (G.log && G.log.length) DATA.pads.filter((p) => !p.hub).forEach((p, i) => { const a = hash(p.x, p.z) * 6.283; place(G.log[i % G.log.length], 'bush', p.x + Math.cos(a) * (p.r + 80), p.z + Math.sin(a) * (p.r + 80), WS, a + 1.57); });
    const inst = [...sets.values()].filter((s) => s.items.length);
    return { chunks: chunks.filter((c) => c.b.i.length), inst, footprints: fp };
  }
  window.PPF_MODELS = { buildScene, ringMesh, COL };
})();
