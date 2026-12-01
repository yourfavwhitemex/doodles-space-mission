// Pastel Planet Flyers — flight model, collision and checkpoint logic (shared by the game and the validation tools)
(function (root) {
  'use strict';
  const D = Math.PI / 180;
  const C = {
    MIN: 25, CRUISE: 110, MAX: 180, BOOST: 250, LAND: 35,
    ALT_MIN: 15, ALT_MAX: 5000, SPAWN: 450,
    BANK: 50 * D, PITCH: 88 * D,
    WORLD: 16000, WARN: 700,
    BOOST_S: 4, RECHARGE_S: 8,
    DT: 1 / 120,
    RING_R: 70,
    LAND_ALT: 120, LAND_ZONE: 260,
    JET: 3.2, JET_TURN: 3.1, LOOP_RATE: 2.1, // real ground speed = speed * JET (jet feel); turning scaled so routes stay flyable
  };
  // Modest handling differences; every ship can finish every mission.
  const SHIPS = [
    { id: 'cyan_glider', name: 'Cyan Twin Engine', role: 'Fast', blurb: 'Swept cyan wings and two big cream engines.', turn: 0.95, climb: 1.0, accel: 1.1, speed: 1.06, settle: 1.0,
      pal: { body: '#93dcf8', trim: '#f9c6dd', accent: '#b9a9f5', glass: '#d6ecc9', dark: '#3f4a66' } },
    { id: 'pink_flyer', name: 'Pink Rocket Car', role: 'Balanced', blurb: 'A bubbly pink car with a rocket strapped to the roof.', turn: 1.0, climb: 1.0, accel: 1.0, speed: 1.0, settle: 1.0,
      pal: { body: '#ff8fc8', trim: '#fde6ee', accent: '#b8aef0', glass: '#b9b0ee', dark: '#4b3a63' } },
    { id: 'white_explorer', name: 'White Explorer', role: 'Stable', blurb: 'A sleek white explorer with a lavender ring and a bubble dome.', turn: 0.96, climb: 0.96, accel: 1.0, speed: 1.0, settle: 1.4,
      pal: { body: '#fbf3f6', trim: '#bdb5fa', accent: '#8fdcf7', glass: '#c3bcf6', dark: '#454062' } },
    { id: 'flower_cruiser', name: 'Mint Flower Pod', role: 'Relaxed handling', blurb: 'A mint pod with a daisy, antennae and a strapped-on engine.', turn: 0.9, climb: 0.92, accel: 0.92, speed: 0.97, settle: 1.3,
      pal: { body: '#a6efc6', trim: '#f7a9d3', accent: '#b9b4f6', glass: '#c9b4ef', dark: '#46405f' } },
    { id: 'lavender_saucer', name: 'Lavender Saucer', role: 'Agile', blurb: 'A round saucer with a bubble canopy.', turn: 1.14, climb: 1.12, accel: 1.06, speed: 0.98, settle: 0.85,
      pal: { body: '#b6b1f7', trim: '#8fe3f7', accent: '#71aaf2', glass: '#4f4a9e', dark: '#3d3a66' } },
  ];
  const shipById = (id) => SHIPS.find((s) => s.id === id && !s.hidden) || SHIPS[0];

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const wrapA = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  const approach = (v, t, rate, dt) => v + (t - v) * Math.min(1, rate * dt);

  function newState(x, z, alt, heading, speed) {
    return { x, z, alt, heading, speed: speed ?? C.CRUISE, throttle: speed ?? C.CRUISE, bank: 0, pitch: 0, vy: 0,
      boost: C.BOOST_S, boosting: false, boostLock: false, warn: 0, outside: false, mode: 'fly' };
  }
  function copyState(s) { return Object.assign({}, s); }

  // input: steer -1..1 (right +), climb -1..1, throttleAxis -1..1, boost bool
  function step(s, inp, ship, dt) {
    if (s.mode !== 'fly') return;
    const bankT = clamp(inp.steer, -1, 1) * C.BANK;
    const cl = clamp(inp.climb, -1, 1), inv = Math.cos(s.bank) < 0;
    // loops: hold full climb (or dive) past vertical and the nose keeps coming round, over the top and back to level
    const looping = Math.abs(cl) > 0.9 && (inv || Math.abs(s.pitch) > 80 * D);
    if (!(looping && inv)) s.bank = approach(s.bank, bankT, (3.2 / ship.settle + 0.6) * (Math.abs(bankT) < Math.abs(s.bank) ? 2.2 : 1), dt); // levels out quickly when you let go
    if (looping) s.pitch += Math.sign(cl) * (inv ? -1 : 1) * C.LOOP_RATE * dt;
    else if (inv) s.pitch = approach(s.pitch, 0, 1.5, dt); // let go upside down: roll upright and level off
    else { const pitchT = Math.sign(cl) * Math.pow(Math.abs(cl), 1.8) * C.PITCH; s.pitch = approach(s.pitch, pitchT, 2.6, dt); } // light input = gentle climb, full input = straight up or down
    // past vertical the same attitude is described as facing the other way, upside down
    if (s.pitch > Math.PI / 2) { s.pitch = Math.PI - s.pitch; s.heading = wrapA(s.heading + Math.PI); s.bank = wrapA(s.bank + Math.PI); }
    else if (s.pitch < -Math.PI / 2) { s.pitch = -Math.PI - s.pitch; s.heading = wrapA(s.heading + Math.PI); s.bank = wrapA(s.bank + Math.PI); }
    // throttle
    s.throttle = clamp(s.throttle + inp.throttleAxis * 70 * dt, C.MIN, C.MAX);
    // boost
    if (inp.boost && !s.boostLock && s.boost > 0) { s.boosting = true; s.boost -= dt; if (s.boost <= 0) { s.boost = 0; s.boostLock = true; } }
    else { s.boosting = false; s.boost = Math.min(C.BOOST_S, s.boost + dt * C.BOOST_S / C.RECHARGE_S); if (s.boostLock && s.boost > 1) s.boostLock = false; }
    const vT = s.boosting ? C.BOOST * ship.speed : s.throttle * ship.speed;
    const acc = (s.boosting ? 120 : vT > s.speed ? 45 : 60) * ship.accel;
    s.speed += clamp(vT - s.speed, -acc * dt, acc * dt);
    s.speed = clamp(s.speed, C.MIN, C.BOOST * 1.1);
    // turning: bank drives yaw rate
    const yawRate = C.JET_TURN * 0.82 * ship.turn * Math.sin(s.bank) / Math.sin(C.BANK) * (s.speed > 200 ? 0.88 : 1);
    s.heading = wrapA(s.heading + yawRate * dt);
    // vertical
    const vyT = s.speed * C.JET * Math.sin(s.pitch) * (0.85 + 0.15 * ship.climb);
    s.vy = approach(s.vy, vyT, 14, dt);
    s.alt += s.vy * dt;
    if (s.alt < C.ALT_MIN) { s.alt = C.ALT_MIN; if (s.vy < 0) s.vy = 0; }
    if (s.alt > C.ALT_MAX) { s.alt = C.ALT_MAX; if (s.vy > 0) s.vy = 0; }
    // move
    const hor = s.speed * C.JET * Math.cos(s.pitch);
    s.x += Math.sin(s.heading) * hor * dt;
    s.z -= Math.cos(s.heading) * hor * dt;
    // boundaries: warning, then a gentle guiding turn back (no invisible wall)
    const W = C.WORLD;
    const edge = Math.min(s.x, s.z, W - s.x, W - s.z);
    s.warn = edge < C.WARN ? clamp(1 - edge / C.WARN, 0, 1) : 0;
    s.outside = edge < 0;
    if (edge < 0) {
      const toC = Math.atan2(W / 2 - s.x, -(W / 2 - s.z));
      const err = wrapA(toC - s.heading);
      const k = clamp(-edge / 400, 0.15, 1);
      s.heading = wrapA(s.heading + clamp(err, -1, 1) * 0.9 * k * dt);
      s.bank = approach(s.bank, Math.sign(err) * C.BANK * 0.6, 2 * k, dt);
      // soft cushion far out
      const lim = 900;
      if (s.x < -lim) s.x += (-lim - s.x) * Math.min(1, 2 * dt);
      if (s.z < -lim) s.z += (-lim - s.z) * Math.min(1, 2 * dt);
      if (s.x > W + lim) s.x += (W + lim - s.x) * Math.min(1, 2 * dt);
      if (s.z > W + lim) s.z += (W + lim - s.z) * Math.min(1, 2 * dt);
    }
  }

  // ---------- authored terrain heightmap ----------
  let HM = null; let HN = 768;
  function decodeHeight(b64) {
    let bytes;
    if (typeof atob === 'function') { const bin = atob(b64); bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); }
    else bytes = Uint8Array.from(Buffer.from(b64, 'base64'));
    // uint16 little-endian, height = v/20 - 200
    const n = bytes.length >> 1, f = new Float32Array(n); for (let i = 0; i < n; i++) f[i] = (bytes[i * 2] | (bytes[i * 2 + 1] << 8)) / 20 - 200;
    HN = Math.round(Math.sqrt(n)); return f;
  }
  function setHeight(arr) { HM = arr; HN = Math.round(Math.sqrt(arr.length)); }
  function heightField() { return { data: HM, n: HN }; }
  function groundAt(x, z) {
    if (!HM) return 0;
    let u = x / C.WORLD * HN - 0.5, v = z / C.WORLD * HN - 0.5;
    if (u < -1 || v < -1 || u > HN || v > HN) return 0;
    u = clamp(u, 0, HN - 1.001); v = clamp(v, 0, HN - 1.001);
    const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
    const a = HM[j * HN + i], b = HM[j * HN + i + 1], c = HM[(j + 1) * HN + i], d = HM[(j + 1) * HN + i + 1];
    return (a * (1 - fu) + b * fu) * (1 - fv) + (c * (1 - fu) + d * fu) * fv;
  }

  // ---------- obstacles ----------
  function buildGrid(obs, cell) {
    cell = cell || 500;
    const n = Math.ceil(C.WORLD / cell) + 2;
    const cells = new Array(n * n);
    for (let i = 0; i < cells.length; i++) cells[i] = [];
    let maxR = 0;
    for (const o of obs) maxR = Math.max(maxR, o[2]);
    for (const o of obs) {
      const x0 = Math.floor((o[0] - o[2]) / cell) + 1, x1 = Math.floor((o[0] + o[2]) / cell) + 1;
      const z0 = Math.floor((o[1] - o[2]) / cell) + 1, z1 = Math.floor((o[1] + o[2]) / cell) + 1;
      for (let gz = Math.max(0, z0); gz <= Math.min(n - 1, z1); gz++)
        for (let gx = Math.max(0, x0); gx <= Math.min(n - 1, x1); gx++) cells[gz * n + gx].push(o);
    }
    return { cell, n, cells };
  }
  function cellAt(g, x, z) {
    const gx = Math.floor(x / g.cell) + 1, gz = Math.floor(z / g.cell) + 1;
    if (gx < 0 || gz < 0 || gx >= g.n || gz >= g.n) return null;
    return g.cells[gz * g.n + gx];
  }
  // forgiving cylinder test: footprint radius * 0.85
  function hitTest(g, x, z, alt) {
    const gh = groundAt(x, z); if (gh > C.ALT_MIN && alt < gh - 3) return [x, z, 0, gh, 'terrain'];
    const c = cellAt(g, x, z); if (!c) return null;
    for (const o of c) {
      const dx = x - o[0], dz = z - o[1], r = o[2] * 0.85;
      if (dx * dx + dz * dz < r * r && alt < o[3] - 4) return o;
    }
    return null;
  }
  function topNear(g, x, z, pad) {
    let t = groundAt(x, z);
    for (let a = 0; a < 8 && pad > 0; a++) { const ang = a / 8 * Math.PI * 2; t = Math.max(t, groundAt(x + Math.cos(ang) * pad, z + Math.sin(ang) * pad), groundAt(x + Math.cos(ang) * pad * 0.5, z + Math.sin(ang) * pad * 0.5)); }
    const cs = g.cell; const seen = new Set();
    for (let ox = -pad; ox <= pad; ox += cs) for (let oz = -pad; oz <= pad; oz += cs) {
      const c = cellAt(g, x + ox, z + oz); if (!c || seen.has(c)) continue; seen.add(c);
      for (const o of c) { const d = Math.hypot(x - o[0], z - o[1]); if (d < o[2] + pad) t = Math.max(t, o[3]); }
    }
    return t;
  }

  // ---------- rings ----------
  function makeRings(pts, closed) {
    const n = pts.length;
    return pts.map((p, i) => {
      const prev = i > 0 ? pts[i - 1] : closed ? pts[n - 1] : null;
      const next = i < n - 1 ? pts[i + 1] : closed ? pts[0] : null;
      let dx = 0, dz = 0;
      if (prev) { const l = Math.hypot(p[0] - prev[0], p[1] - prev[1]); dx += (p[0] - prev[0]) / l; dz += (p[1] - prev[1]) / l; }
      if (next) { const l = Math.hypot(next[0] - p[0], next[1] - p[1]); dx += (next[0] - p[0]) / l; dz += (next[1] - p[1]) / l; }
      const l = Math.hypot(dx, dz) || 1;
      return { x: p[0], z: p[1], alt: p[2], nx: dx / l, nz: dz / l, r: C.RING_R, i };
    });
  }
  // segment (a->b) crossing a ring plane within radius
  function crossRing(r, ax, aal, az, bx, bal, bz) {
    const s0 = (ax - r.x) * r.nx + (az - r.z) * r.nz;
    const s1 = (bx - r.x) * r.nx + (bz - r.z) * r.nz;
    if (!(s0 < 0 && s1 >= 0) && !(s0 > 0 && s1 <= 0)) return false;
    const t = s0 / (s0 - s1);
    const px = ax + (bx - ax) * t, pa = aal + (bal - aal) * t, pz = az + (bz - az) * t;
    const d2 = (px - r.x) ** 2 + (pa - r.alt) ** 2 + (pz - r.z) ** 2;
    return d2 < (r.r * 1.05) ** 2;
  }

  // ---------- simple autopilot (route validation & medal calibration) ----------
  function autopilot(s, target, after, opts) {
    const dx = target.x - s.x, dz = target.z - s.z;
    const dist = Math.hypot(dx, dz);
    // aim slightly before the ring along its normal for a straight entry
    const lead = Math.min(dist * 0.35, 220);
    const ax = target.x - target.nx * lead, az = target.z - target.nz * lead;
    const want = Math.atan2(ax - s.x, -(az - s.z));
    const err = wrapA(want - s.heading);
    const steer = clamp(err * 3.0, -1, 1);
    const climb = clamp((target.alt - s.alt) / 35 - s.vy / 120, -1, 1);
    const boost = opts && opts.boost && Math.abs(err) < 0.25 && dist > 500;
    return { steer, climb, throttleAxis: 1, boost };
  }

  root.PPF_SIM = { decodeHeight, setHeight, heightField, groundAt, C, D, SHIPS, shipById, clamp, wrapA, approach, newState, copyState, step, buildGrid, hitTest, topNear, makeRings, crossRing, autopilot };
})(typeof window !== 'undefined' ? window : globalThis);
