// Doodles Space Mission — main game
(function () {
  'use strict';
  const S = window.PPF_SIM, DATA = window.PPF_DATA, MED = window.PPF_MEDALS, ART = window.PPF_ART, C = S.C, D = S.D;
  const $ = (id) => document.getElementById(id);
  const clamp = S.clamp, lerp = (a, b, t) => a + (b - a) * t;
  const W0 = C.WORLD;
  if (!CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath(); };
  }

  // ------------------------------------------------------------------ content tables
  const ROUTES = [
    { id: 'daisy_drift', name: 'Daisy Drift', region: 'Daisy Coast', diff: 'Easy', focus: 'Wide turns above open meadows' },
    { id: 'river_runner', name: 'River Runner', region: 'Mint Riverlands', diff: 'Easy', focus: 'Follow river bends and coastal bays' },
    { id: 'canyon_curve', name: 'Canyon Curve', region: 'Peach Canyons', diff: 'Medium', focus: 'Weave between the mesa cliffs' },
    { id: 'pink_canopy', name: 'Pink Canopy', region: 'Pink Delta', diff: 'Medium', focus: 'Forest clearings and lagoons' },
    { id: 'planet_loop', name: 'Planet Loop', region: 'All regions', diff: 'Hard', focus: 'Tour all four map sections' },
  ];
  const MAPS = [
    { id: 'northwest', ref: 'Northwest daisy meadow and mountains.png', file: 'maps/northwest.jpg', col: 0, row: 0 },
    { id: 'northeast', ref: 'Pastel Desert Coast and Crater Basin.png', file: 'maps/northeast.jpg', col: 1, row: 0 },
    { id: 'southwest', ref: 'Mint riverlands, islands, and spaceport.png', file: 'maps/southwest.jpg', col: 0, row: 1 },
    { id: 'southeast', ref: 'Southeastern Pink Forest Delta.png', file: 'maps/southeast.jpg', col: 1, row: 1 },
  ];
  const SHIP_REF = { pink_flyer: 'Pink flying car with roof-mounted engine', flower_cruiser: 'Mint and lavender flower-decorated ship', lavender_saucer: 'Lavender UFO with bubble canopy', white_explorer: 'White ship with lavender rear ring', cyan_glider: 'Cyan winged ship with twin engines' };
  const NOZZLES = { pink_flyer: [[0.5, 0.93]], flower_cruiser: [[0.5, 0.97]], lavender_saucer: [[0.32, 0.84], [0.68, 0.84]], white_explorer: [[0.4, 0.98], [0.6, 0.98]], cyan_glider: [[0.22, 0.97], [0.78, 0.97]] };
  const TRAILS = [
    { id: 'pink', name: 'Bubblegum', color: '#ff9ad5' },
    { id: 'mint', name: 'Mint', color: '#9ff0c6' },
    { id: 'butter', name: 'Butter', color: '#ffe68a', req: 'Discover 3 landmarks', ok: (s) => s.discoveries.length >= 3 },
    { id: 'sky', name: 'Sky', color: '#9fdcff', req: 'Collect 15 energy orbs', ok: (s) => s.orbs.length >= 15 },
    { id: 'lilac', name: 'Lilac', color: '#c6b5ff', req: 'Earn any time-trial medal', ok: (s) => Object.keys(s.medals).length > 0 },
    { id: 'coral', name: 'Coral', color: '#ffb39a', req: 'Complete 4 deliveries', ok: (s) => s.deliveries.length >= 4 },
    { id: 'rainbow', name: 'Rainbow', color: 'rainbow', req: 'Earn 3 gold medals', ok: (s) => Object.values(s.medals).filter((m) => m === 'gold').length >= 3 },
  ];
  const RAINBOW = ['#ff9ad5', '#ffc29a', '#ffe68a', '#9ff0c6', '#9fdcff', '#c6b5ff'];
  const padById = (id) => DATA.pads.find((p) => p.id === id);

  // ------------------------------------------------------------------ save
  const SAVE_KEY = 'pastelPlanetFlyers.save', SAVE_VERSION = 2;
  const reducedPref = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  function defaultSave() {
    return { version: SAVE_VERSION, ship: 'pink_flyer', trail: 'pink', tutorialDone: false, completed: {}, medals: {}, pbs: {}, discoveries: [], orbs: [], deliveries: [],
      settings: { invert: false, steer: 1, mouse: true, touch: 1, touchControls: 'auto', music: 0.45, fx: 0.8, muted: false, reducedMotion: reducedPref, shake: true } };
  }
  let storageOK = true, save = defaultSave();
  function migrate(o) {
    const d = defaultSave();
    if (!o || typeof o !== 'object') return d;
    // v1 -> v2: pointer steering became the default control scheme
    if ((o.version || 1) < 2 && o.settings) o.settings.mouse = true;
    const out = Object.assign(d, o); out.settings = Object.assign(defaultSave().settings, o.settings || {}); out.version = SAVE_VERSION;
    for (const k of ['discoveries', 'orbs', 'deliveries']) if (!Array.isArray(out[k])) out[k] = [];
    return out;
  }
  function loadSave() {
    try { const t = '__ppf_test'; localStorage.setItem(t, '1'); localStorage.removeItem(t); const raw = localStorage.getItem(SAVE_KEY); if (raw) save = migrate(JSON.parse(raw)); }
    catch (e) { storageOK = false; }
    if (!storageOK) $('saveNote').classList.remove('hidden');
    if (S.shipById(save.ship).id !== save.ship) save.ship = 'pink_flyer';
    save.trail = TRAILS[0].id; // one default trail until the uploaded trails are added
  }
  function persist() {
    if (!storageOK) return;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { storageOK = false; $('saveNote').classList.remove('hidden'); }
  }
  const routeUnlocked = (i) => i === 0 || !!save.completed[ROUTES[i - 1].id];

  // ------------------------------------------------------------------ audio
  const AU = {
    ctx: null, master: null, music: null, fx: null, eng: null, nextNote: 0, step: 0,
    start() {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const c = this.ctx = new AC();
      this.master = c.createGain(); this.master.connect(c.destination);
      this.music = c.createGain(); this.music.connect(this.master);
      this.fx = c.createGain(); this.fx.connect(this.master);
      const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
      // engine
      const o1 = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
      o1.type = 'sawtooth'; o2.type = 'triangle'; o2.detune.value = 9; f.type = 'lowpass'; f.frequency.value = 500; g.gain.value = 0;
      o1.connect(f); o2.connect(f); f.connect(g); g.connect(this.fx); o1.start(); o2.start();
      const n = c.createBufferSource(); n.buffer = buf; n.loop = true; const bf = c.createBiquadFilter(); bf.type = 'bandpass'; bf.Q.value = 0.7; const wg = c.createGain(); wg.gain.value = 0;
      n.connect(bf); bf.connect(wg); wg.connect(this.fx); n.start();
      this.eng = { o1, o2, f, g, bf, wg };
      this.apply(); this.nextNote = c.currentTime + 0.2;
      // Kenney sound effects: decode each clip once; until a clip is ready the synth version plays
      this.bufs = {};
      const SFX = window.PPF_SFX || {};
      for (const k in SFX) { try { const bin = atob(SFX[k]), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
        const done = (b) => { this.bufs[k] = b; }; const pr = c.decodeAudioData(u.buffer, done, () => {}); if (pr && pr.catch) pr.catch(() => {}); } catch (e) { /* keep synth */ } }
    },
    clip(name, vol, rate) {
      const c = this.ctx, b = this.bufs && this.bufs[name]; if (!c || !b) return false;
      const s = c.createBufferSource(); s.buffer = b; if (rate) s.playbackRate.value = rate;
      const g = c.createGain(); g.gain.value = vol == null ? 0.8 : vol; s.connect(g); g.connect(this.fx); s.start(); return true;
    },
    apply() {
      if (!this.ctx) return; const st = save.settings;
      this.master.gain.value = st.muted ? 0 : 1; this.music.gain.value = st.music * 0.5; this.fx.gain.value = st.fx;
    },
    engine(on, thr, spd, boost) {
      if (!this.eng) return; const t = this.ctx.currentTime, e = this.eng;
      const base = 55 + thr * 70 + (boost ? 45 : 0);
      e.o1.frequency.setTargetAtTime(base, t, 0.08); e.o2.frequency.setTargetAtTime(base * 1.502, t, 0.08);
      e.f.frequency.setTargetAtTime(380 + thr * 700 + (boost ? 900 : 0), t, 0.1);
      e.g.gain.setTargetAtTime(on ? 0.05 + (boost ? 0.05 : 0) : 0, t, 0.15);
      e.bf.frequency.setTargetAtTime(300 + spd * 6, t, 0.2);
      e.wg.gain.setTargetAtTime(on ? clamp(spd / 250, 0, 1.1) * 0.13 : 0, t, 0.2);
    },
    tone(freq, dur, type, vol, when, glide, dest) {
      const c = this.ctx; if (!c) return; when = when || c.currentTime;
      const o = c.createOscillator(), g = c.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(freq, when);
      if (glide) o.frequency.exponentialRampToValueAtTime(glide, when + dur);
      g.gain.setValueAtTime(0.0001, when); g.gain.exponentialRampToValueAtTime(vol || 0.2, when + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      o.connect(g); g.connect(dest || this.fx); o.start(when); o.stop(when + dur + 0.05);
    },
    noiseHit(dur, f0, f1, vol, type, when, dest) {
      const c = this.ctx; if (!c) return; when = when || c.currentTime;
      const s = c.createBufferSource(); s.buffer = this.noise; const f = c.createBiquadFilter(); f.type = type || 'lowpass';
      f.frequency.setValueAtTime(f0, when); f.frequency.exponentialRampToValueAtTime(f1, when + dur);
      const g = c.createGain(); g.gain.setValueAtTime(vol, when); g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      s.connect(f); f.connect(g); g.connect(dest || this.fx); s.start(when, Math.random()); s.stop(when + dur + 0.05);
    },
    sfx(name) {
      const c = this.ctx; if (!c) return; const t = c.currentTime;
      const CLIPV = { boom: 0.75, zap: 0.32, hit: 0.5, pop: 0.7, goo: 0.4, gooped: 0.7, impact: 0.8, orb: 0.6, ring: 0.6, discover: 0.6, complete: 0.7, boost: 0.45, roll: 0.45, land: 0.6, cargo: 0.6, warn: 0.5, click: 0.6, back: 0.6, select: 0.6, toggle: 0.6, open: 0.6, close: 0.6, pause: 0.6, resume: 0.6, start: 0.7 };
      if (name === 'zap') { this.zapN = (this.zapN || 0) + 1; if (this.clip(this.zapN % 2 ? 'zap' : 'zap2', CLIPV.zap, 0.95 + Math.random() * 0.1)) return; }
      else if (name in CLIPV && this.clip(name, CLIPV[name])) return;
      switch (name) {
        case 'ring': this.tone(880, 0.18, 'triangle', 0.18, t); this.tone(1318, 0.3, 'triangle', 0.16, t + 0.08); break;
        case 'orb': [660, 880, 1100, 1320].forEach((f, i) => this.tone(f, 0.16, 'sine', 0.13, t + i * 0.05)); break;
        case 'land': [523, 659, 784].forEach((f) => this.tone(f, 0.8, 'sine', 0.1, t)); break;
        case 'complete': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.45, 'triangle', 0.14, t + i * 0.12)); this.tone(1046, 1.0, 'sine', 0.1, t + 0.5); break;
        case 'impact': this.noiseHit(0.5, 900, 80, 0.5, 'lowpass', t); this.tone(170, 0.4, 'sine', 0.3, t, 45); break;
        case 'boost': this.noiseHit(0.6, 500, 3500, 0.12, 'bandpass', t); break;
        case 'discover': [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.5, 'sine', 0.1, t + i * 0.09)); break;
        case 'click': this.tone(700, 0.06, 'triangle', 0.08, t); break;
        case 'roll': this.noiseHit(0.7, 300, 2600, 0.14, 'bandpass', t); this.tone(520, 0.5, 'sine', 0.05, t, 880); break;
        case 'warn': this.tone(440, 0.2, 'triangle', 0.08, t); this.tone(392, 0.25, 'triangle', 0.08, t + 0.18); break;
        case 'boom': this.noiseHit(0.6, 1200, 60, 0.6, 'lowpass', t); this.tone(120, 0.5, 'sine', 0.3, t, 40); break;
        case 'zap': this.tone(1500, 0.09, 'square', 0.035, t, 520); break;
        case 'pop': this.tone(300, 0.25, 'triangle', 0.16, t, 900); this.noiseHit(0.25, 2400, 300, 0.18, 'bandpass', t); break;
        case 'hit': this.tone(240, 0.08, 'triangle', 0.08, t, 160); break;
        case 'goo': this.tone(220, 0.25, 'sine', 0.08, t, 420); break;
        case 'gooped': this.noiseHit(0.3, 700, 150, 0.25, 'lowpass', t); this.tone(330, 0.3, 'sine', 0.12, t, 140); break;
        case 'cargo': this.tone(392, 0.2, 'square', 0.05, t); this.tone(523, 0.25, 'square', 0.05, t + 0.15); break;
      }
    },
    // relaxed instrumental groove
    tickMusic() {
      const c = this.ctx; if (!c || save.settings.music <= 0.001 || save.settings.muted) { if (c) this.nextNote = c.currentTime + 0.1; return; }
      const spb = 60 / 88 / 2; // eighth notes
      const prog = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]];
      const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
      while (this.nextNote < c.currentTime + 0.25) {
        const s = this.step, bar = Math.floor(s / 8) % 4, ch = prog[bar], t = this.nextNote, e = s % 8;
        if (e === 0) ch.forEach((n) => this.tone(mtof(n), spb * 7.5, 'sine', 0.035, t, null, this.music));
        if (e === 0 || e === 3 || e === 4) this.tone(mtof(ch[0] - 12), spb * 1.8, 'sine', 0.12, t, null, this.music);
        if (e % 2 === 1 || e === 6) this.tone(mtof(ch[(s * 3 + bar) % 4] + 12), spb * 0.9, 'triangle', 0.035, t, null, this.music);
        if (e % 2 === 1) this.noiseHit(0.05, 8000, 6000, 0.03, 'highpass', t, this.music);
        if (e === 4) this.noiseHit(0.12, 1800, 600, 0.05, 'bandpass', t, this.music);
        this.nextNote += spb; this.step++;
      }
    },
  };

  // ------------------------------------------------------------------ canvases
  const glc = $('gl'), ov = $('ov'), ctx = ov.getContext('2d');
  let W = 1, H = 1, DPR = 1, isTouch = false;
  const coarse = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
  isTouch = coarse;
  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = Math.round(innerWidth * DPR); H = Math.round(innerHeight * DPR);
    glc.width = W; glc.height = H; ov.width = W; ov.height = H;
    cockpitCache = null;
    $('rotate').classList.toggle('need', isTouch);
  }

  // ------------------------------------------------------------------ WebGL 3D renderer (gfx.js)
  const GFX = window.PPF_GFX;
  function initGL() { return GFX.init(glc); }
  function placeSection(m, img) { GFX.setMapSection(m.col, m.row, img); }
  function tempSection(m) {
    // clearly identified temporary illustrated fill
    const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
    x.fillStyle = '#b4e886'; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 160; i++) { x.fillStyle = i % 3 ? '#a3dc7a' : '#c9f09a'; x.beginPath(); x.ellipse(Math.random() * 512, Math.random() * 512, 20 + Math.random() * 30, 10 + Math.random() * 14, 0, 0, 7); x.fill(); }
    x.fillStyle = 'rgba(74,61,94,.5)'; x.font = 'bold 28px sans-serif'; x.textAlign = 'center'; x.fillText('TEMPORARY MAP ART', 256, 250); x.font = '18px sans-serif'; x.fillText(m.ref, 256, 280);
    return c;
  }
  // ------------------------------------------------------------------ camera
  function basis(h, p, r) {
    const sh = Math.sin(h), ch = Math.cos(h), sp = Math.sin(p), cp = Math.cos(p), cr = Math.cos(r), sr = Math.sin(r);
    const f = [sh * cp, sp, -ch * cp], u0 = [-sh * sp, cp, ch * sp], r0 = [ch, 0, sh];
    return { f, r: [r0[0] * cr - u0[0] * sr, r0[1] * cr - u0[1] * sr, r0[2] * cr - u0[2] * sr], u: [u0[0] * cr + r0[0] * sr, u0[1] * cr + r0[1] * sr, u0[2] * cr + r0[2] * sr] };
  }
  const cam = { x: 0, y: 0, z: 0, f: [0, 0, -1], r: [1, 0, 0], u: [0, 1, 0], focal: 1, hazeK: 0.00011, roll: 0, mode: 'cockpit' };
  const P = { x: 0, y: 0, z: 0 }; // projection scratch
  function proj(x, y, z) {
    const dx = x - cam.x, dz = z - cam.z, dy = y - cam.y - (dx * dx + dz * dz) / (2 * GFX.CURVE_R);
    const cz = dx * cam.f[0] + dy * cam.f[1] + dz * cam.f[2];
    const cx = dx * cam.r[0] + dy * cam.r[1] + dz * cam.r[2];
    const cy = dx * cam.u[0] + dy * cam.u[1] + dz * cam.u[2];
    P.z = cz; P.cx = cx; P.cy = cy;
    if (cz > 0.01) { P.x = W / 2 + (cx / cz) * cam.focal; P.y = H / 2 - (cy / cz) * cam.focal; }
    return P;
  }

  // ------------------------------------------------------------------ assets
  const IMG = { maps: {}, ships: {} };
  let art = null, shipViews = {}, hazed = new Map();
  function hazeOf(c) {
    if (hazed.has(c)) return hazed.get(c);
    const h = document.createElement('canvas'); h.width = c.width; h.height = c.height; const x = h.getContext('2d');
    x.drawImage(c, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(226,218,250,0.92)'; x.fillRect(0, 0, h.width, h.height);
    hazed.set(c, h); return h;
  }
  function loadImage(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }); }
  function fileToImage(file) { return new Promise((res, rej) => { const u = URL.createObjectURL(file); const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = u; }); }
  function prepareShip(id, img) {
    const ship = S.shipById(id);
    const src = img || ART.placeholderShip(ship.pal, ship.name);
    IMG.ships[id] = src; GFX.setShipImage(id, src);
    const k = 72 / Math.max(src.width, src.height);
    shipViews[id] = { w: src.width * k, l: src.height * k, temp: !img };
  }
  async function loadAll() {
    const total = MAPS.length + S.SHIPS.length; let done = 0; const missing = [];
    const prog = () => { $('loadFill').style.width = (done / total * 100).toFixed(0) + '%'; };
    // map sections stream in one at a time (nearest the spaceport first)
    const order = ['southwest', 'northwest', 'southeast', 'northeast'].map((id) => MAPS.find((m) => m.id === id));
    const mapJobs = order.map(async (m) => {
      try { const img = await loadImage(m.file); IMG.maps[m.id] = img; placeSection(m, img); }
      catch (e) { missing.push({ kind: 'map', m }); }
      done++; prog();
    });
    const shipJobs = S.SHIPS.map(async (sh) => {
      try { const img = await loadImage('ships/' + sh.id + '.png'); prepareShip(sh.id, img); }
      catch (e) { missing.push({ kind: 'ship', sh }); }
      done++; prog();
    });
    const maskJob = loadImage('maps/biome.png').then((img) => GFX.setBiome(img)).catch(() => {});
    loadImage('maps/fx.png').then((img) => GFX.setFx(img)).catch(() => {});
    await Promise.all([...mapJobs, ...shipJobs, maskJob]);
    return missing;
  }
  function showFix(missing) {
    $('loadFix').classList.remove('hidden'); $('loadMsg').textContent = 'A few files need your help.';
    const rows = $('fixRows'); rows.innerHTML = '';
    for (const it of missing) {
      const label = it.kind === 'map' ? it.m.ref : SHIP_REF[it.sh.id];
      const r = document.createElement('label'); r.className = 'fileRow';
      r.innerHTML = `<span><b>${it.kind === 'map' ? 'Map section' : 'Ship'}:</b> ${label}<br><span class="muted" data-st>Not loaded — temporary art will be used</span></span>`;
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
      inp.onchange = async () => {
        const f = inp.files[0]; if (!f) return;
        try {
          const img = await fileToImage(f);
          if (it.kind === 'map') { IMG.maps[it.m.id] = img; placeSection(it.m, img); } else prepareShip(it.sh.id, img);
          it.fixed = true; r.querySelector('[data-st]').textContent = 'Loaded ' + f.name;
        } catch (e) { r.querySelector('[data-st]').textContent = 'Could not read that file'; }
      };
      r.appendChild(inp); rows.appendChild(r);
    }
    return new Promise((res) => { $('fixGo').onclick = () => {
      for (const it of missing) if (!it.fixed) { if (it.kind === 'map') { const t = tempSection(it.m); IMG.maps[it.m.id] = t; placeSection(it.m, t); } else prepareShip(it.sh.id, null); }
      res();
    }; });
  }

  // ------------------------------------------------------------------ world sprites
  const SC = []; // scenery
  const DRAW_DIST = { tree: 4200, rock: 2600, flower: 1300, mountain: 12000, mesa: 12000, cloud: 9500, tower: 9000, station: 7000 };
  let sceneryGrid = null, obsGrid = null;
  function buildWorld() {
    S.setHeight(S.decodeHeight(window.PPF_HEIGHT));
    obsGrid = S.buildGrid(DATA.obstacles, 500);
    for (const p of DATA.pads) { p.y = S.groundAt(p.x, p.z); p.deck = p.y + 10; }
    const trees3d = [];
    const clouds = [];
    for (const e of DATA.scenery) {
      const [type, x, z, s] = e;
      if (type === 'cloud') { if (isTouch && clouds.length % 3 === 2) { clouds.push(null); continue; } clouds.push(e); continue; }
      const v = Math.abs((x * 7 + z * 13) | 0) % 3;
      if (type === 'tree') { trees3d.push({ x, z, s, v }); continue; }
      if (type === 'tower' || type === 'station') continue; // modelled in 3D
      const it = { type, x, z, v, y: S.groundAt(x, z), w: 0, h: 0, img: type === 'tree' ? 'tree' + v : type };
      if (type === 'tree') { it.w = 205 * s; it.h = 205 * s; }
      else if (type === 'tower') { it.w = 130; it.h = 195; }
      else if (type === 'station') { it.w = 140; it.h = 140; }
      else continue;
      SC.push(it);
    }
    GFX.setClouds(clouds.filter(Boolean).map((e) => e.slice(1)));
    GFX.setAtlas(art);
    GFX.buildTerrain();
    GFX.setScene(window.PPF_MODELS.buildScene(DATA, trees3d, { mobile: isTouch }));
    // swap in the nature models (decoded in the background); keep the built-in ones if that fails
    if (window.PPF_ASSETS) window.PPF_ASSETS.load().then((glb) => {
      GFX.setScene(window.PPF_MODELS.buildScene(DATA, trees3d, { mobile: isTouch, glb }));
      window.PPF_DEBUG && (window.PPF_DEBUG.glb = Object.fromEntries(Object.entries(glb).map(([k, v]) => [k, v.length])));
    }).catch((e) => { console.warn('[PPF] nature models unavailable:', e.message); window.PPF_GLB_ERR = e.message; });
    const cell = 1000, n = Math.ceil(W0 / cell);
    sceneryGrid = { cell, n, cells: Array.from({ length: n * n }, () => []) };
    for (const it of SC) { const gx = clamp(Math.floor(it.x / cell), 0, n - 1), gz = clamp(Math.floor(it.z / cell), 0, n - 1); sceneryGrid.cells[gz * n + gx].push(it); }
  }

  // ------------------------------------------------------------------ particles (pooled)
  const PARTS = []; for (let i = 0; i < 420; i++) PARTS.push({ on: false });
  let partHead = 0;
  function emit(x, y, z, vx, vy, vz, life, size, color, kind) {
    const p = PARTS[partHead]; partHead = (partHead + 1) % PARTS.length;
    p.on = true; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.life = life; p.max = life; p.size = size; p.color = color; p.kind = kind || 0;
  }
  function burst(x, y, z, n, colors, speed, size, life) {
    for (let i = 0; i < n; i++) { const a = Math.random() * 7, b = Math.random() * 2 - 1, s = speed * (0.4 + Math.random() * 0.6);
      emit(x, y, z, Math.cos(a) * s * Math.sqrt(1 - b * b), b * s, Math.sin(a) * s * Math.sqrt(1 - b * b), life * (0.6 + Math.random() * 0.6), size * (0.6 + Math.random() * 0.8), colors[i % colors.length], 1); }
  }

  // ------------------------------------------------------------------ input
  const keys = new Set();
  const inp = { steer: 0, climb: 0, throttleAxis: 0, boost: false, fire: false };
  const mouse = { x: 0, y: 0, moved: false, thrust: false, fire: false, wheel: 0, wheelT: 0, downT: 0, timer: 0 };
  function barrelRoll() {
    const s = G.s; if (!s || s.mode !== 'fly' || G.roll || G.crash) return;
    G.roll = { t: 0, dur: 0.85, dir: s.bank < -0.05 ? -1 : 1 }; AU.sfx('roll');
  }
  const touch = { stickId: null, sx: 0, sy: 0, ox: 0, oy: 0, thrId: null, boost: false, thrSet: null, fire: false };
  function readInput(dt) {
    if (window.PPF_AUTO) { const o = window.PPF_AUTO(G, S); if (o) { Object.assign(inp, o); return; } }
    const st = save.settings;
    let steer = 0, climb = 0;
    const k = (a, b) => keys.has(a) || keys.has(b);
    const kSteer = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0);
    const kClimb = (k('KeyW', 'ArrowUp') ? 1 : 0) - (k('KeyS', 'ArrowDown') ? 1 : 0);
    if (touch.stickId !== null) { const tz = (v) => (Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88); steer = clamp(tz(touch.sx) * st.touch, -1, 1); climb = clamp(-tz(touch.sy) * st.touch, -1, 1); }
    else if (kSteer || kClimb) { steer = kSteer; climb = kClimb; }
    else if (st.mouse && mouse.moved && !isTouch && G.camMode === 'overhead' && G.s) {
      // overhead: the ship turns toward the pointer (north-up map)
      const q = proj(G.s.x, G.s.alt, G.s.z); const dx = mouse.x * DPR - q.x, dy = mouse.y * DPR - q.y;
      if (Math.hypot(dx, dy) > 70 * DPR) { const d = S.wrapA(Math.atan2(dx, -dy) - G.s.heading); steer = Math.abs(d) < 0.06 ? 0 : clamp(d * 1.3, -1, 1); }
    }
    else if (st.mouse && mouse.moved && !isTouch) {
      const dz = (v) => (Math.abs(v) < 0.2 ? 0 : (v - Math.sign(v) * 0.2) / 0.8);
      steer = clamp(dz((mouse.x - innerWidth / 2) / (innerWidth * 0.32)), -1, 1);
      climb = clamp(dz(-(mouse.y - innerHeight * 0.45) / (innerHeight * 0.3)), -1, 1);
    }
    if (!touch.stickId && !kClimb && mouse.wheelT > 0) { climb = mouse.wheel; mouse.wheelT -= dt; }
    if (st.invert) climb = -climb;
    steer = clamp(steer * st.steer, -1, 1); climb = clamp(climb * Math.min(1.2, st.steer), -1, 1);
    inp.steer = S.approach(inp.steer, steer, 7, dt); inp.climb = S.approach(inp.climb, climb, 7, dt);
    inp.throttleAxis = (keys.has('KeyR') ? 1 : 0) - (keys.has('KeyF') ? 1 : 0);
    inp.boost = keys.has('ShiftLeft') || keys.has('ShiftRight') || touch.boost || mouse.thrust;
    inp.fire = keys.has('KeyX') || keys.has('KeyJ') || keys.has('Enter') || touch.fire || mouse.fire;
    if (touch.thrSet !== null && G.s) { G.s.throttle = touch.thrSet; }
  }
  function useTouchUI() { const m = save.settings.touchControls; return m === 'on' || (m === 'auto' && isTouch); }

  // ------------------------------------------------------------------ game state
  const G = {
    screen: 'loading', mission: null, s: null, prev: null, ship: S.SHIPS[0], rings: null, ringIdx: 0, time: 0, penalty: 0,
    running: false, paused: false, crash: null, prot: 0, lastSafe: null, safeT: 0, camMode: 'cockpit', camState: null,
    land: null, landedPad: null, phase: null, tut: null, toastQ: [], waypoint: null, shake: 0, flash: 0, boostSeen: 0, camSwitched: false,
    titleT: 0, prompt: '', promptInfo: false, nearPad: null, landOk: false, warnOn: false, finished: false, missionTime: 0, deliveryTimer: 0,
  };

  // 3D ship models load on demand (one per ship); until then the stacked-slice ship is shown
  const ship3dReq = {};
  function loadShip3D(id) {
    if (ship3dReq[id]) return; ship3dReq[id] = 1;
    const go = () => { try { GFX.setShip3D(id, window.PPF_SHIPS3D[id]); } catch (e) { console.warn('[PPF] 3D ship', id, e.message); } };
    if (window.PPF_SHIPS3D && window.PPF_SHIPS3D[id]) return go();
    const sc = document.createElement('script'); sc.src = 'js/ship3d/' + id + '.js'; sc.onload = go; sc.onerror = () => { ship3dReq[id] = 0; }; document.head.appendChild(sc);
  }
  // engines in model units (x right, y up, z back) for the 3D ships
  const NOZ3D = { pink_flyer: [[0, 0.97, 1.62]], flower_cruiser: [[-0.55, 0.6, 1.55], [0.55, 0.6, 1.55]], lavender_saucer: [[0, 0.42, 1.45]],
    white_explorer: [[-0.55, 0.28, 1.75], [0.55, 0.28, 1.75]], cyan_glider: [[-0.92, 0.75, 1.0], [0.92, 0.75, 1.0]] };
  const FLAME_STYLE = { pink_flyer: 'flameW', flower_cruiser: 'flameW', lavender_saucer: 'flameC', white_explorer: 'flameC', cyan_glider: 'flameC' };
  function shipScale() { return G.camMode === 'overhead' ? 1.9 : 1; }
  function nozzlesWorld(s, roll) {
    const v = shipViewFor(), sc = shipScale(), b = basis(s.heading, s.pitch, s.bank + (roll || 0)), info = GFX.ship3dInfo && GFX.ship3dInfo(G.ship.id);
    const at = (lx, ly, lb) => [s.x + b.r[0] * lx + b.u[0] * ly - b.f[0] * lb, s.alt + b.r[1] * lx + b.u[1] * ly - b.f[1] * lb, s.z + b.r[2] * lx + b.u[2] * ly - b.f[2] * lb];
    if (info) { const k = Math.max(v.w, v.l) * sc * 0.95 / info.size; return NOZ3D[G.ship.id].map((n) => at(n[0] * k, (n[1] - info.cy) * k, n[2] * k)); }
    return NOZZLES[G.ship.id].map((n) => at((n[0] - 0.5) * v.w * sc, 0, ((n[1] - 0.5) * v.l + 1.5) * sc));
  }
  function shipViewFor() { return shipViews[G.ship.id]; }
  function trailColor(i) { const t = TRAILS.find((t) => t.id === save.trail) || TRAILS[0]; return t.color === 'rainbow' ? RAINBOW[(i || 0) % RAINBOW.length] : t.color; }

  function spawn(x, z, alt, heading, speed) {
    G.s = S.newState(x, z, alt, heading, speed || C.CRUISE); G.prev = S.copyState(G.s);
    G.lastSafe = { x, z, alt, heading }; G.safeT = 0; G.crash = null; G.prot = 0; G.land = null; G.landedPad = null;
    G.camState = null; inp.steer = inp.climb = 0;
  }
  function startMission(m) {
    AU.sfx('start');
    hudCache.hintView = null;
    G.mission = m; G.ship = S.shipById(save.ship); loadShip3D(G.ship.id);
    G.rings = null; G.ringIdx = 0; G.time = 0; G.penalty = 0; G.finished = false; G.phase = null; G.tut = null; G.boostSeen = 0; G.camSwitched = false; G.missionTime = 0;
    G.camMode = save.view || 'overhead'; G.trails = { L: [], R: [] }; G.ribbons = null; G.bursts = []; G.roll = null;
    G.enemies = []; G.bolts = []; G.goo = []; G.debris = []; G.shield = COMBAT.SHIELD; G.hitT = 9; G.fireCool = 0; G.spawnT = 1; G.muzzle = 1;
    const sp = DATA.spaceport;
    if (m.kind === 'free') spawn(sp.x, sp.z + 300, C.SPAWN, 0);
    else if (m.kind === 'checkpoint' || m.kind === 'trial') {
      const r = DATA.routes[m.route]; G.rings = S.makeRings(r.rings, false); const s0 = r.spawn; spawn(s0[0], s0[1], s0[2], s0[3]);
    } else if (m.kind === 'tutorial') {
      const t = DATA.tutorial; spawn(t.spawn[0], t.spawn[1], t.spawn[2], t.spawn[3]);
      const rr = S.makeRings(t.rings, false); G.tut = { step: 0, hold: 0, marker: rr[0], rings: [rr[1], rr[2]], idx: 0 };
    } else if (m.kind === 'delivery') {
      const d = DATA.deliveries.find((x) => x.id === m.delivery), pk = padById(d.from);
      const dir = Math.atan2(W0 / 2 - pk.x, W0 / 2 - pk.z); let sx = pk.x + Math.sin(dir) * 1500, sz = pk.z + Math.cos(dir) * 1500;
      const hd = Math.atan2(pk.x - sx, -(pk.z - sz));
      let top = 0; for (let i = 0; i <= 20; i++) top = Math.max(top, S.topNear(obsGrid, lerp(sx, pk.x, i / 20), lerp(sz, pk.z, i / 20), 80));
      spawn(sx, sz, Math.max(280, top + 90), hd);
      G.phase = { d, stage: 'pickup', t: 0 };
    }
    G.running = true; G.paused = false;
    showScreen('play');
    AU.start();
  }
  function restartMission() { if (G.mission) startMission(G.mission); }

  function currentTarget() {
    const m = G.mission; if (!m) return null;
    if (G.rings && G.ringIdx < G.rings.length) { const r = G.rings[G.ringIdx]; return { x: r.x, z: r.z, alt: r.alt, kind: 'ring', label: 'Ring ' + (G.ringIdx + 1) }; }
    if (G.tut) {
      const t = G.tut;
      if (t.step === 0) return { x: t.marker.x, z: t.marker.z, alt: t.marker.alt, kind: 'beacon', label: 'Marker' };
      if (t.step <= 2) { const r = t.rings[t.step - 1]; return { x: r.x, z: r.z, alt: r.alt, kind: 'ring', label: t.step === 1 ? 'High ring' : 'Low ring' }; }
      if (t.step === 5) { const p = nearestHubPad(); return { x: p.x, z: p.z, alt: 0, kind: 'pad', label: p.name, pad: p }; }
      return null;
    }
    if (G.phase) {
      const ph = G.phase; const p = padById(ph.stage === 'pickup' || ph.stage === 'loading' ? ph.d.from : ph.d.to);
      if (ph.stage === 'loading' || ph.stage === 'done') return null;
      return { x: p.x, z: p.z, alt: 0, kind: 'pad', label: p.name, pad: p };
    }
    return null;
  }
  function nearestHubPad() { let b = null, bd = 1e12; for (const p of DATA.pads) if (p.hub) { const d = Math.hypot(p.x - G.s.x, p.z - G.s.z); if (d < bd) { bd = d; b = p; } } return b; }

  // Doodles-style headings: each letter in the logo's pastel colours
  function brandText(h, t) {
    const PAL = ['#ffb0dc', '#aebff9', '#98e9ec', '#98efc4', '#fde27a', '#fdc68c']; let k = 0; h.textContent = ''; h.setAttribute('aria-label', t);
    for (const ch of t) { if (ch === ' ') { h.appendChild(document.createTextNode(' ')); continue; } const sp = document.createElement('span'); sp.className = 'lt'; sp.setAttribute('aria-hidden', 'true'); sp.textContent = ch; sp.style.color = PAL[k++ % PAL.length]; h.appendChild(sp); }
  }
  function toast(msg) {
    const el = document.createElement('div'); el.className = 'toast'; el.textContent = msg; $('toasts').appendChild(el);
    setTimeout(() => el.remove(), 3200);
    while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
  }

  // ------------------------------------------------------------------ simulation tick
  function tick(dt) {
    const s = G.s; if (!s) return;
    readInput(dt);
    if (!G.finished) G.time += dt;
    // crash / respawn
    if (G.crash) {
      G.crash.t += dt;
      if (G.crash.t > 1.25) {
        const L = G.lastSafe; const keep = { boost: s.boost };
        Object.assign(s, S.newState(L.x, L.z, Math.max(L.alt, S.groundAt(L.x, L.z) + 70), L.heading, C.CRUISE)); G.trails = { L: [], R: [] }; G.ribbons = null; G.bursts = []; G.roll = null; s.boost = keep.boost; G.prev = S.copyState(s);
        G.crash = null; G.prot = 3; G.camState = null;
      }
      return;
    }
    G.prot = Math.max(0, G.prot - dt);
    // landing sequence (assisted)
    if (G.land) {
      const L = G.land; L.t += dt; const k = clamp(L.t / L.dur, 0, 1), e = k * k * (3 - 2 * k);
      if (L.type === 'down') {
        s.x = lerp(L.x0, L.tx, e); s.z = lerp(L.z0, L.tz, e); s.alt = lerp(L.a0, L.pad.deck + 3, e); s.speed = lerp(L.v0, 0, e);
        s.bank = lerp(L.b0, 0, e); s.pitch = lerp(L.p0, 0, e); s.heading = L.h0 + S.wrapA(L.h1 - L.h0) * e;
        if (k >= 1) { G.land = null; s.mode = 'landed'; onLanded(L.pad); }
      } else {
        s.alt = lerp(L.base, L.base + 70, e); s.speed = lerp(0, 60, e); s.pitch = Math.sin(k * Math.PI) * 10 * D;
        s.x += Math.sin(s.heading) * s.speed * C.JET * dt; s.z -= Math.cos(s.heading) * s.speed * C.JET * dt;
        if (k >= 1) { G.land = null; s.mode = 'fly'; s.throttle = 90; s.speed = 60; G.landedPad = null; }
      }
      return;
    }
    if (s.mode === 'landed') { landingPhaseTick(dt); return; }
    const px = s.x, pz = s.z, pa = s.alt;
    const wasBoost = s.boosting;
    S.step(s, inp, G.ship, dt);
    if (s.boosting && !wasBoost) AU.sfx('boost');
    if (G.roll) { const R = G.roll; R.t += dt; const k = R.t / R.dur; const j = Math.sin(Math.PI * Math.min(1, k)) * 70 * R.dir * dt;
      s.x += Math.cos(s.heading) * j; s.z += Math.sin(s.heading) * j; if (k >= 1) G.roll = null; }
    // rocket trail: engine positions, sampled ~60 times a second
    G.trailTick = (G.trailTick || 0) + 1;
    if (G.trailTick % 2 === 0) {
      const noz = nozzlesWorld(s, rollAngle());
      if (!G.ribbons || G.ribbons.length !== noz.length) G.ribbons = noz.map(() => []);
      noz.forEach((p, i) => { const arr = G.ribbons[i]; arr.unshift([p[0], p[1], p[2], G.time]); while (arr.length > 2 && G.time - arr[arr.length - 1][3] > 0.75) arr.pop(); });
    }
    if (s.boosting && !wasBoost) { const n = nozzlesWorld(s, rollAngle()); const c = n.reduce((a, p) => [a[0] + p[0] / n.length, a[1] + p[1] / n.length, a[2] + p[2] / n.length], [0, 0, 0]); (G.bursts = G.bursts || []).push({ x: c[0], y: c[1], z: c[2], t: G.time }); }
    if (s.boosting) G.boostSeen += dt;
    // obstacle collision (checked every fixed step, ~2 units apart at boost)
    if (G.prot <= 0 && S.hitTest(obsGrid, s.x, s.z, s.alt)) { doCrash(); return; }
    // rings
    if (G.rings && G.ringIdx < G.rings.length) {
      const r = G.rings[G.ringIdx];
      if (S.crossRing(r, px, pa, pz, s.x, s.alt, s.z)) { passRing(r); G.ringIdx++; if (G.ringIdx >= G.rings.length) finishMission(); }
    }
    if (G.tut) tutorialTick(dt, px, pa, pz);
    // orbs (free flight and deliveries)
    if (G.mission.kind === 'free' || G.mission.kind === 'delivery') {
      for (let i = 0; i < DATA.orbs.length; i++) {
        const o = DATA.orbs[i]; if (save.orbs.includes(i)) continue;
        const dx = o[0] - s.x, dz = o[1] - s.z, da = o[2] - s.alt;
        if (dx * dx + dz * dz + da * da < 46 * 46) { save.orbs.push(i); persist(); AU.sfx('orb'); burst(o[0], o[2], o[1], 18, ['#bff7e2', '#ffb3dc', '#fff3a8'], 60, 5, 0.9); toast(`Energy orb ${save.orbs.length}/${DATA.orbs.length}`); checkTrails(); }
      }
    }
    regrowTick();
    if (blastersOn()) { combatTick(dt); if (G.crash) return; }
    // discoveries
    for (const l of DATA.landmarks) {
      if (save.discoveries.includes(l.id)) continue;
      if (Math.hypot(l.x - s.x, l.z - s.z) < l.r) { save.discoveries.push(l.id); persist(); AU.sfx('discover'); toast('Discovered: ' + l.name + ' ★'); checkTrails(); }
    }
    // last safe location
    G.safeT += dt;
    if (G.safeT > 1 && !s.outside) { G.safeT = 0; if (S.topNear(obsGrid, s.x, s.z, 160) < s.alt - 70 && G.prot <= 0) G.lastSafe = { x: s.x, z: s.z, alt: s.alt, heading: s.heading }; }
    // landing availability
    evalLanding();
    // engine trail particles
    if (false) { // trail particles removed
      const v = shipViewFor(), len = v.l;
      const fx = Math.sin(s.heading), fz = -Math.cos(s.heading);
      const nz = NOZZLES[G.ship.id];
      G.trailI = (G.trailI || 0) + 1;
      if (G.trailI % (s.boosting ? 1 : 2) === 0) for (const n of nz) {
        const lat = (n[0] - 0.5) * v.w;
        emit(s.x - fx * len * 0.5 + fz * -lat, s.alt - 1, s.z - fz * len * 0.5 + fx * lat, -fx * 8 + (Math.random() - .5) * 4, (Math.random() - .5) * 3, -fz * 8 + (Math.random() - .5) * 4,
          s.boosting ? 0.8 : 0.5, s.boosting ? 3.2 : 2.2, trailColor(G.trailI >> 1), 0);
      }
    }
  }

  // ------------------------------------------------------------------ combat: blasters and Gloomlings
  const COMBAT = { MAX: 6, HP: 3, BOLT: 1600, RATE: 0.14, SHIELD: 5, GOO: 650 };
  const ENEMY_TINTS = [[1, 1, 1], [1.12, 0.86, 1.02], [0.86, 1.02, 1.08]];
  const combatOn = () => !!G.mission && (G.mission.kind === 'free' || G.mission.kind === 'delivery') && !!G.enemies; // Gloomlings appear here
  const blastersOn = () => !!G.mission && !!G.bolts; // you can shoot in every mode
  function shipFwd(s) { const cp = Math.cos(s.pitch); return [Math.sin(s.heading) * cp, Math.sin(s.pitch), -Math.cos(s.heading) * cp]; }
  function spawnEnemy(s) {
    const a = s.heading + (Math.random() - 0.5) * 2.0, d = 1700 + Math.random() * 1500;
    const x = clamp(s.x + Math.sin(a) * d, 300, W0 - 300), z = clamp(s.z - Math.cos(a) * d, 300, W0 - 300);
    const g = Math.max(0, S.groundAt(x, z)), y = clamp(s.alt + (Math.random() - 0.5) * 240, g + 140, g + 1000);
    G.enemies.push({ x, y, z, vx: 0, vy: 0, vz: 0, yaw: a + Math.PI, hp: COMBAT.HP, r: 24 + Math.random() * 8, cool: 2 + Math.random() * 2, flash: 0, ph: Math.random() * 6.283, tint: ENEMY_TINTS[G.enemies.length % 3] });
  }
  function popEnemy(e, byShip) {
    e.dead = true; AU.sfx('pop'); burst(e.x, e.y, e.z, 26, ['#c9bcf7', '#ffb3dc', '#ffffff', '#fff3a8'], 90, 7, 0.9);
    G.bursts.push({ x: e.x, y: e.y, z: e.z, t: G.time });
    save.pops = (save.pops || 0) + 1; persist();
    if (!byShip) toast(`Gloomling popped! (${save.pops})`);
  }
  function shieldHit(n) {
    if (G.prot > 0 || G.crash || G.land) return;
    G.shield -= n; G.hitT = 0; G.flash = 0.22; AU.sfx('hit');
    if (save.settings.shake && !save.settings.reducedMotion) G.shake = 0.25;
    if (G.shield <= 0) { G.shield = COMBAT.SHIELD; AU.sfx('gooped'); doCrash(); toast('Gooped! Shields recharged — back to safety'); G.goo = []; }
  }
  function combatTick(dt) {
    const s = G.s; if (s.mode !== 'fly') return;
    const f = shipFwd(s), vS = s.speed * C.JET, pv = [f[0] * vS, f[1] * vS, f[2] * vS];
    // shields recharge after a short break from being hit
    G.hitT += dt; if (G.hitT > 4 && G.shield < COMBAT.SHIELD) { G.shield++; G.hitT = 2.6; }
    // fire: alternating blasters, gently guided toward a Gloomling near your aim
    G.fireCool -= dt;
    if (inp.fire && G.fireCool <= 0) {
      G.fireCool = COMBAT.RATE; G.muzzle = -G.muzzle;
      const v = shipViewFor(), rx = Math.cos(s.heading), rz = Math.sin(s.heading);
      const m = [s.x + rx * v.w * 0.3 * G.muzzle + f[0] * v.l * 0.4, s.alt - 2 + f[1] * v.l * 0.4, s.z + rz * v.w * 0.3 * G.muzzle + f[2] * v.l * 0.4];
      let dir = f, best = 0.95;
      for (const e of G.enemies) { const dx = e.x - m[0], dy = e.y - m[1], dz = e.z - m[2], d = Math.hypot(dx, dy, dz); if (d > 2400) continue;
        const c = (dx * f[0] + dy * f[1] + dz * f[2]) / d; if (c > best) { best = c; const t = d / (COMBAT.BOLT + vS); const tx = dx + e.vx * t, ty = dy + e.vy * t, tz = dz + e.vz * t, l = Math.hypot(tx, ty, tz); dir = [tx / l, ty / l, tz / l]; } }
      const sp = COMBAT.BOLT + vS;
      G.bolts.push({ x: m[0], y: m[1], z: m[2], vx: dir[0] * sp, vy: dir[1] * sp, vz: dir[2] * sp, life: 1.3 });
      AU.sfx('zap'); emit(m[0], m[1], m[2], dir[0] * 60, dir[1] * 60, dir[2] * 60, 0.15, 7, '#fff3a8', 0);
    }
    // Gloomlings: drift until you come close, then swoop in front of you and lob goo
    G.spawnT -= dt;
    if (G.spawnT <= 0 && combatOn()) { G.spawnT = 2.2 + Math.random() * 2; if (G.enemies.length < COMBAT.MAX && Math.hypot(s.x - DATA.spaceport.x, s.z - DATA.spaceport.z) > 900) spawnEnemy(s); }
    for (const e of G.enemies) {
      const dx = s.x - e.x, dy = s.alt - e.y, dz = s.z - e.z, d = Math.hypot(dx, dy, dz);
      if (d > 7500) { e.dead = true; continue; }
      e.flash = Math.max(0, e.flash - dt); e.ph += dt;
      let tx, ty, tz, vmax;
      if (d < 2600) {
        const o = e.ph * 0.5, R = 300 + 80 * Math.sin(e.ph * 0.7);
        tx = s.x + f[0] * 620 + Math.cos(o) * R; tz = s.z + f[2] * 620 + Math.sin(o) * R; ty = s.alt + 40 + Math.sin(o * 1.3) * 90;
        vmax = Math.max(260, vS * 1.08);
      } else { tx = e.x + Math.cos(e.ph * 0.3) * 200; tz = e.z + Math.sin(e.ph * 0.3) * 200; ty = e.y; vmax = 120; }
      const ax = tx - e.x, ay = ty - e.y, az = tz - e.z, al = Math.hypot(ax, ay, az) || 1, want = Math.min(vmax, al * 1.6);
      const k = Math.min(1, dt * 2.2);
      e.vx += (ax / al * want - e.vx) * k; e.vy += (ay / al * want - e.vy) * k; e.vz += (az / al * want - e.vz) * k;
      e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
      const g = Math.max(0, S.groundAt(e.x, e.z)) + 70; if (e.y < g) { e.y = g; if (e.vy < 0) e.vy = 0; }
      e.yaw += S.wrapA(Math.atan2(dx, -dz) - e.yaw) * Math.min(1, dt * 5);
      if (d < e.r + 26) { popEnemy(e, true); shieldHit(2); continue; }
      if (d < 1500) { e.cool -= dt;
        if (e.cool <= 0) { e.cool = 2.2 + Math.random() * 1.8; const t = d / COMBAT.GOO;
          const qx = dx + pv[0] * t * 0.7, qy = dy + pv[1] * t * 0.7, qz = dz + pv[2] * t * 0.7, l = Math.hypot(qx, qy, qz);
          G.goo.push({ x: e.x, y: e.y, z: e.z, vx: qx / l * COMBAT.GOO, vy: qy / l * COMBAT.GOO, vz: qz / l * COMBAT.GOO, life: 3 }); if (d < 1100) AU.sfx('goo'); } }
    }
    // blaster bolts
    for (const b of G.bolts) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.life -= dt;
      if (b.y < S.groundAt(b.x, b.z)) { b.life = 0; continue; }
      for (const e of G.enemies) { if (e.dead) continue; const q = e.r * 1.5;
        if (Math.abs(e.x - b.x) < q && Math.abs(e.z - b.z) < q && Math.hypot(e.x - b.x, e.y - b.y, e.z - b.z) < q) {
          b.life = 0; e.hp--; e.flash = 0.12; if (e.hp <= 0) popEnemy(e); else { AU.sfx('hit'); burst(b.x, b.y, b.z, 6, ['#fff3a8', '#ffffff'], 50, 4, 0.4); } break; } }
      // scenery: anything a bolt touches gets blown up
      if (b.life > 0 && GFX.blastAt && b.y < S.groundAt(b.x, b.z) + 480) { const hits = GFX.blastAt(b.x, b.y, b.z, 8); if (hits.length) { b.life = 0; blowUp(hits); } }
    }
    // flying debris
    for (const d of G.debris) { d.vy -= 520 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.life -= dt; d.spin += dt * 9;
      const g = S.groundAt(d.x, d.z); if (d.y < g + d.r) { d.y = g + d.r; d.vy = Math.abs(d.vy) * 0.35; d.vx *= 0.6; d.vz *= 0.6; } }
    G.debris = G.debris.filter((d) => d.life > 0);
    // goo blobs
    for (const q of G.goo) {
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.life -= dt;
      if (q.y < S.groundAt(q.x, q.z)) { q.life = 0; continue; }
      if (Math.hypot(q.x - s.x, q.y - s.alt, q.z - s.z) < 30) { q.life = 0; burst(q.x, q.y, q.z, 10, ['#ffb3dc', '#c9bcf7'], 50, 5, 0.5); shieldHit(1); }
    }
    G.enemies = G.enemies.filter((e) => !e.dead); G.bolts = G.bolts.filter((b) => b.life > 0); G.goo = G.goo.filter((q) => q.life > 0);
  }

  // ------------------------------------------------------------------ blowing up scenery
  const BLAST_COL = { tree: ['#8fdc9a', '#5fbf7a', '#c08a78', '#ffe68a'], rock: ['#c9bcf7', '#a996e0', '#ffffff'], bush: ['#8fdc9a', '#c9f2b5', '#ffffff'],
    camp: ['#ff9a8a', '#c08a78', '#ffe68a', '#ffffff'], beach: ['#ffd9b5', '#c08a78', '#9fdcf8', '#ffffff'] };
  const DEBRIS_TINT = { tree: [[0.55, 0.85, 0.55], [0.75, 0.55, 0.45]], rock: [[0.8, 0.76, 0.98], [0.66, 0.62, 0.9]], bush: [[0.55, 0.85, 0.55], [0.75, 0.95, 0.65]],
    camp: [[0.95, 0.55, 0.5], [0.75, 0.55, 0.45], [0.95, 0.85, 0.6]], beach: [[1, 0.85, 0.7], [0.75, 0.55, 0.45]] };
  const REGROW = [];
  function blowUp(hits) {
    // a hit on part of a building takes the whole building with it
    for (const h of hits.slice()) if (h.cat === 'camp') for (const more of GFX.blastAt(h.x, 0, h.z, 12, true)) hits.push(more);
    let cx = 0, cy = 0, cz = 0, big = 0;
    for (const h of hits) { cx += h.x; cy += h.y; cz += h.z; big = Math.max(big, h.size); }
    cx /= hits.length; cy /= hits.length; cz /= hits.length;
    const cat = hits[0].cat, cols = BLAST_COL[cat] || BLAST_COL.camp, tints = DEBRIS_TINT[cat] || DEBRIS_TINT.camp;
    AU.sfx('boom'); burst(cx, cy, cz, 30, cols.concat(['#fff3a8', '#ffffff']), 110 + big, 9, 1.0);
    G.bursts.push({ x: cx, y: cy, z: cz, t: G.time });
    for (let i = 0; i < 9; i++) { const a = Math.random() * 6.283, sp = 90 + Math.random() * 160;
      G.debris.push({ x: cx, y: cy, z: cz, vx: Math.cos(a) * sp, vy: 160 + Math.random() * 220, vz: Math.sin(a) * sp, r: 4 + Math.random() * Math.min(10, big * 0.08), life: 1.6 + Math.random() * 0.8, spin: Math.random() * 6, tint: tints[i % tints.length] }); }
    if (save.settings.shake && !save.settings.reducedMotion && Math.hypot(cx - G.s.x, cz - G.s.z) < 600) G.shake = Math.max(G.shake || 0, 0.25);
    // whatever was solid there stops being in the way
    const gone = []; for (const o of DATA.obstacles) if (o[2] > 0 && Math.hypot(o[0] - cx, o[1] - cz) < big + o[2] * 0.6) { gone.push([o, o[2]]); o[2] = 0; }
    G.blasted = (G.blasted || 0) + 1;
    REGROW.push({ at: performance.now() + 75000, hits, gone });
  }
  function regrowTick() {
    const now = performance.now();
    while (REGROW.length && REGROW[0].at < now) { const r = REGROW.shift(); for (const h of r.hits) GFX.unblast(h); for (const [o, rad] of r.gone) o[2] = rad; }
  }
  function passRing(r) {
    AU.sfx('ring'); burst(r.x, r.alt, r.z, 22, ['#ffe68a', '#ffffff', '#ff9ad5'], 80, 6, 0.8);
  }
  function doCrash() {
    const s = G.s; G.crash = { t: 0 }; AU.sfx('impact');
    burst(s.x, s.alt, s.z, 36, ['#ffffff', '#ffd1e6', '#c9bcf7', '#ffe68a'], 70, 8, 1.1);
    if (save.settings.shake && !save.settings.reducedMotion) G.shake = 0.6;
    G.flash = 0.5;
    if (G.mission.kind === 'trial') { G.penalty += 5; toast('Bump! +5 s'); } else toast('Bump! Back to safety…');
  }
  function evalLanding() {
    const s = G.s; G.nearPad = null; G.landOk = false; G.prompt = ''; G.promptInfo = false;
    let best = null, bd = 1e12;
    for (const p of DATA.pads) { const d = Math.hypot(p.x - s.x, p.z - s.z); if (d < p.r + C.LAND_ZONE && d < bd) { bd = d; best = p; } }
    if (!best) return;
    G.nearPad = best;
    const agl = s.alt - best.deck;
    if (agl > C.LAND_ALT) { G.prompt = `${best.name}: descend below ${C.LAND_ALT} to land`; G.promptInfo = true; return; }
    if (s.speed > C.LAND + 0.5) { G.prompt = `${best.name}: slow below ${Math.round(C.LAND * C.JET)} (F / throttle down)`; G.promptInfo = true; return; }
    G.landOk = true; G.prompt = useTouchUI() ? `Tap LAND to set down on ${best.name}` : `Press E to land on ${best.name}`;
  }
  function tryLand() {
    const s = G.s; if (!s || G.crash || G.land) return;
    if (s.mode === 'landed') return takeoff();
    if (!G.landOk || !G.nearPad) { if (G.prompt) toast(G.prompt); return; }
    const p = G.nearPad; const d = Math.hypot(p.x - s.x, p.z - s.z);
    const f = Math.min(1, (p.r * 0.35) / Math.max(1, d));
    G.land = { type: 'down', t: 0, dur: 2.6, pad: p, x0: s.x, z0: s.z, a0: s.alt, v0: s.speed, b0: s.bank, p0: s.pitch, h0: s.heading, h1: s.heading, tx: p.x + (s.x - p.x) * f, tz: p.z + (s.z - p.z) * f };
    s.mode = 'landing'; s.boosting = false; AU.sfx('land');
  }
  function takeoff() {
    const s = G.s; if (s.mode !== 'landed') return;
    if (G.phase && G.phase.stage === 'loading') { toast('Still loading cargo…'); return; }
    G.land = { type: 'up', t: 0, dur: 2.0, base: s.alt }; s.mode = 'takeoff'; AU.sfx('boost');
  }
  function onLanded(p) {
    G.landedPad = p;
    const m = G.mission;
    if (G.tut && G.tut.step === 5 && p.hub) { G.tut.step = 6; finishMission(); return; }
    if (G.phase) {
      const ph = G.phase;
      if (ph.stage === 'pickup' && p.id === ph.d.from) { ph.stage = 'loading'; ph.t = 0; AU.sfx('cargo'); return; }
      if (ph.stage === 'deliver' && p.id === ph.d.to) { ph.stage = 'done'; finishMission(); return; }
      toast(ph.stage === 'pickup' ? `This is ${p.name} — pick up at ${padById(ph.d.from).name}` : `Deliver to ${padById(ph.d.to).name}`);
    }
    if (m.kind === 'free') toast('Landed at ' + p.name + ' — nice and gentle!');
  }
  function landingPhaseTick(dt) {
    const ph = G.phase; if (!ph) return;
    if (ph.stage === 'loading') { ph.t += dt; if (ph.t > 2) { ph.stage = 'deliver'; AU.sfx('cargo'); toast(`${ph.d.cargo} loaded!`); } }
  }
  function tutorialTick(dt, px, pa, pz) {
    const t = G.tut, s = G.s;
    if (t.step === 0) {
      const want = Math.atan2(t.marker.x - s.x, -(t.marker.z - s.z));
      if (Math.abs(S.wrapA(want - s.heading)) < 14 * D) { t.hold += dt; if (t.hold > 0.4) { t.step = 1; AU.sfx('ring'); } } else t.hold = 0;
    } else if (t.step === 1 || t.step === 2) {
      const r = t.rings[t.step - 1];
      if (S.crossRing(r, px, pa, pz, s.x, s.alt, s.z)) { passRing(r); t.step++; }
    } else if (t.step === 3) { if (G.boostSeen > 0.6) { t.step = 4; AU.sfx('ring'); } }
    else if (t.step === 4) { if (G.camSwitched) { t.step = 5; AU.sfx('ring'); } }
  }
  const TUT_TEXT = [
    'Bank toward the pink marker (A / D or the stick)',
    'Climb through the high ring (W / push up)',
    'Descend through the low ring (S / pull down)',
    'Hold Shift / BOOST to activate boost',
    'Press C / CAM to switch camera views',
    'Throttle down below 35 (F) and land on a spaceport pad (E / LAND)',
  ];
  function checkTrails() {
    return; // trail colour picker removed; custom trails coming from your uploads
    for (const t of TRAILS) if (t.ok && t.ok(save) && !(save.trailsSeen || []).includes(t.id)) { save.trailsSeen = (save.trailsSeen || []).concat(t.id); persist(); toast(`New engine trail: ${t.name}!`); }
  }
  function finishMission() {
    if (G.finished) return; G.finished = true;
    const m = G.mission; AU.sfx('complete');
    const total = G.time + G.penalty;
    const res = { title: 'Mission complete!', lines: [], medal: null };
    if (m.kind === 'checkpoint' || m.kind === 'trial') {
      const R = ROUTES.find((r) => r.id === m.route);
      save.completed[m.route] = true;
      res.title = R.name + (m.kind === 'trial' ? ' — Time Trial' : ' — complete!');
      res.lines.push(`Rings: ${G.rings.length} / ${G.rings.length}`);
      if (m.kind === 'trial') {
        const md = MED[m.route]; const medal = total <= md.gold ? 'gold' : total <= md.silver ? 'silver' : total <= md.bronze ? 'bronze' : null;
        const pbKey = 'trial_' + m.route; const prev = save.pbs[pbKey]; const isPB = !prev || total < prev;
        if (isPB) save.pbs[pbKey] = total;
        const rank = { gold: 3, silver: 2, bronze: 1 };
        if (medal && (!save.medals[m.route] || rank[medal] > rank[save.medals[m.route]])) save.medals[m.route] = medal;
        res.medal = medal;
        res.lines.push(`Time: <b>${fmt(total)}</b>${G.penalty ? ` (incl. +${G.penalty}s bumps)` : ''}`);
        res.lines.push(`Personal best: ${fmt(save.pbs[pbKey])}${isPB ? ' — new best!' : ''}`);
        res.lines.push(`Medals: 🥇 ${fmt(md.gold)} · 🥈 ${fmt(md.silver)} · 🥉 ${fmt(md.bronze)}`);
      } else {
        res.lines.push(`Time: ${fmt(total)}`);
        const pbKey = 'run_' + m.route; if (!save.pbs[pbKey] || total < save.pbs[pbKey]) save.pbs[pbKey] = total;
      }
      const i = ROUTES.findIndex((r) => r.id === m.route); if (ROUTES[i + 1] && !save['seen_' + ROUTES[i + 1].id]) { save['seen_' + ROUTES[i + 1].id] = 1; res.lines.push(`Unlocked: ${ROUTES[i + 1].name}`); }
    } else if (m.kind === 'delivery') {
      const d = G.phase.d; if (!save.deliveries.includes(d.id)) save.deliveries.push(d.id);
      res.title = 'Delivered!'; res.lines.push(`${d.cargo}: ${padById(d.from).name} → ${padById(d.to).name}`); res.lines.push(`Time: ${fmt(total)}`);
      const k = 'del_' + d.id; const isPB = !save.pbs[k] || total < save.pbs[k]; if (isPB) save.pbs[k] = total; res.lines.push(`Personal best: ${fmt(save.pbs[k])}${isPB ? ' — new best!' : ''}`);
    } else if (m.kind === 'tutorial') {
      save.tutorialDone = true; res.title = 'First Flight complete!'; res.lines.push('You can climb, bank, boost, switch views and land. The planet is yours to explore.');
    }
    persist(); checkTrails();
    G.results = res;
    setTimeout(() => { if (G.finished && G.screen === 'play') showResults(); }, m.kind === 'tutorial' || m.kind === 'delivery' ? 900 : 1200);
  }
  const fmt = (t) => { if (t == null) return '—'; const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); };

  // ------------------------------------------------------------------ rendering
  let cockpitCache = null;
  const drawList = [];
  function setupCamera(rs, dt, time) {
    const baseFov = (isTouch ? 62 : 58) * D;
    const boostF = G.s && G.s.boosting ? (save.settings.reducedMotion ? 2 : 9) * D : 0;
    cam.fovT = S.approach(cam.fovT || baseFov, baseFov + boostF, 3, dt);
    let fov = cam.fovT;
    let x, y, z, h, p, r;
    if (G.screen !== 'play' && !G.running || !rs) {
      // title flyover: high and wide, showing the curve of the planet
      G.titleT += dt; const a = G.titleT * 0.02;
      x = 8000 + Math.cos(a) * 5200; z = 8000 + Math.sin(a) * 5200; y = 1700; h = a + Math.PI * 0.85; p = -16 * D; r = -5 * D;
      cam.mode = 'title';
    } else {
      const sh = G.shake > 0 ? G.shake : 0;
      const jx = sh ? (Math.random() - .5) * sh * 6 : 0, jy = sh ? (Math.random() - .5) * sh * 6 : 0;
      cam.mode = G.camMode;
      const roll = rollAngle();
      if (G.camMode === 'cockpit') { x = rs.x; y = rs.alt + 2; z = rs.z; h = rs.heading; p = rs.pitch - 4 * D; r = rs.bank + roll; }
      else if (G.camMode === 'chase') {
        let cs = G.camState;
        if (!cs) cs = G.camState = { h: rs.heading, x: rs.x, y: rs.alt + 40, z: rs.z };
        cs.h = cs.h + S.wrapA(rs.heading - cs.h) * Math.min(1, dt * 4.5);
        const fx = Math.sin(cs.h), fz = -Math.cos(cs.h);
        const tx = rs.x - fx * 170, tz = rs.z - fz * 170, ty = rs.alt + 95;
        cs.x = lerp(cs.x, tx, Math.min(1, dt * 11)); cs.z = lerp(cs.z, tz, Math.min(1, dt * 11)); cs.y = lerp(cs.y, ty, Math.min(1, dt * 5));
        x = cs.x; z = cs.z; y = Math.max(cs.y, S.groundAt(x, z) + 18);
        const lx = rs.x + Math.sin(rs.heading) * 110 - x, lz = rs.z - Math.cos(rs.heading) * 110 - z, ly = rs.alt + 10 - y;
        h = Math.atan2(lx, -lz); p = Math.atan2(ly, Math.hypot(lx, lz)); r = rs.bank * 0.25;
      } else {
        // overhead: north-up map, camera follows the ship from above
        let cs = G.camState; const want = OVER_H + rs.alt * 0.2;
        if (!cs || cs.kind !== 'over') cs = G.camState = { kind: 'over', hgt: want };
        cs.hgt = lerp(cs.hgt, want, Math.min(1, dt * 2));
        x = rs.x; y = rs.alt + cs.hgt; z = rs.z; h = 0; p = -89.99 * D; r = 0; fov = 54 * D;
      }
      x += jx; y += jy;
    }
    const b = basis(h, p, r);
    cam.x = x; cam.y = y; cam.z = z; cam.f = b.f; cam.r = b.r; cam.u = b.u; cam.roll = r; cam.h = h; cam.p = p;
    cam.focal = (H / 2) / Math.tan(fov / 2);
    cam.hazeK = cam.mode === 'overhead' ? 0.00003 : 0.00008 / (1 + Math.max(0, y - 1500) / 3000);
    cam.near = cam.mode === 'cockpit' ? 1.2 : 4; cam.far = 140000;
  }
  const OVER_H = 1450;
  function rollAngle() { const R = G.roll; if (!R) return 0; const k = clamp(R.t / R.dur, 0, 1); return R.dir * Math.PI * 2 * (k * k * (3 - 2 * k)); }
  function render(alpha, dt, time) {
    const rs = G.s ? interp(G.prev, G.s, alpha) : null;
    setupCamera(rs, dt, time);
    const live = !!(rs && G.running);
    // ---- 3D scene
    const over = cam.mode === 'overhead';
    const bb = [], orbs = [];
    if (live && (G.mission.kind === 'free' || G.mission.kind === 'delivery')) {
      for (let i = 0; i < DATA.orbs.length; i++) { if (save.orbs.includes(i)) continue; const o = DATA.orbs[i];
        if (Math.hypot(o[0] - cam.x, o[1] - cam.z) > 6000) continue; orbs.push({ x: o[0], y: o[2] + Math.sin(time * 2 + i) * 6, z: o[1], r: over ? 34 : 24 }); }
    }
    let ship = null; const flames = []; const fx = { flames: [], ribbons: [], bursts: [] };
    if (live && !G.crash) {
      const v = shipViewFor(); const roll = rollAngle();
      const b = basis(rs.heading, rs.pitch, rs.bank + roll);
      const blink = G.prot > 0 && Math.floor(time * 10) % 2 === 0 ? 0.55 : 1;
      const sc = G.camMode === 'overhead' ? 1.9 : 1;
      ship = { id: G.ship.id, x: rs.x, y: rs.alt, z: rs.z, basis: b, w: v.w * sc, l: v.l * sc, thick: Math.max(v.w, v.l) * 0.09 * sc, heading: rs.heading, rollTotal: rs.bank + roll,
        ground: S.groundAt(rs.x, rs.z), shadow: true, visible: G.camMode !== 'cockpit', blink };
      if (G.camMode !== 'cockpit' && rs.mode !== 'landed') {
        // drawn cartoon flames at each engine, flickering through the four frames
        const noz = nozzlesWorld(rs, roll), boost = G.s.boosting, Lb = Math.max(v.w, v.l) * sc * (boost ? 0.5 : 0.32) / Math.sqrt(noz.length);
        const fr = Math.floor(time * 14) % 4, style = FLAME_STYLE[G.ship.id] || 'flameC';
        const back = [-b.f[0], -b.f[1], -b.f[2]];
        noz.forEach((p, i) => fx.flames.push({ p, axis: back, len: Lb * (1 + 0.06 * Math.sin(time * 31 + i * 2)), w: Lb * 0.66, rect: style + ((fr + i) % 4) }));
      }
    }
    const rings3d = [];
    if (live) {
      const tint = (k) => k === 0 ? [1, 0.84, 0.36] : k === 1 ? [1, 1, 1] : [0.86, 0.8, 1];
      if (G.rings) for (let i = G.ringIdx; i < Math.min(G.rings.length, G.ringIdx + 3); i++) rings3d.push(Object.assign({ tint: tint(i - G.ringIdx) }, G.rings[i]));
      if (G.tut && (G.tut.step === 1 || G.tut.step === 2)) { rings3d.push(Object.assign({ tint: tint(0) }, G.tut.rings[G.tut.step - 1])); if (G.tut.step === 1) rings3d.push(Object.assign({ tint: tint(1) }, G.tut.rings[1])); }
    }
    if (false && live && !G.crash && G.camMode !== 'cockpit' && G.ribbons) { // engine ribbon trail removed
      // rainbow (or chosen-colour) ribbon trails from the engines
      const t = TRAILS.find((q) => q.id === save.trail) || TRAILS[0], rainbow = t.color === 'rainbow', fr = Math.floor(time * 8) % 4;
      const col = rainbow ? [1, 1, 1, 0.95] : hexRGB(t.color).concat([0.95]);
      const v = shipViewFor(), wd = Math.max(v.w, v.l) * shipScale() * (G.s.boosting ? 0.24 : 0.17) / Math.sqrt(G.ribbons.length);
      const noz = rs.mode !== 'landed' ? nozzlesWorld(rs, rollAngle()) : null;
      G.ribbons.forEach((arr, i) => { if (!noz || arr.length < 3) return; const maxAge = G.camMode === 'overhead' ? 0.75 : 0.42; const pts = [noz[i]].concat(arr.filter((p) => G.time - p[3] < maxAge));
        if (pts.length > 2) fx.ribbons.push({ pts, w: wd, rect: (rainbow ? 'rainbow' : 'mono') + fr, col, taper: true }); });
    }
    if (G.bursts) { G.bursts = G.bursts.filter((q) => G.time - q.t < 0.55);
      const v = shipViewFor(), L = Math.max(v.w, v.l) * shipScale();
      for (const q of G.bursts) { const k = (G.time - q.t) / 0.55; fx.bursts.push({ x: q.x, y: q.y, z: q.z, r: L * (0.18 + 0.32 * k), rect: 'bring' + Math.min(3, Math.floor(k * 4)), col: [1, 1, 1, 1 - k * 0.5] }); } }
    let enemies = null, shots = null;
    if (live && blastersOn()) {
      const sc = over ? 2.4 : 1.3; enemies = []; shots = [];
      for (const e of G.enemies) enemies.push({ x: e.x, y: e.y + Math.sin(e.ph * 2.2) * 6, z: e.z, yaw: e.yaw, r: e.r * sc, squash: e.flash > 0 ? 1.18 : 1 + Math.sin(e.ph * 4) * 0.04, flash: e.flash > 0, tint: e.tint });
      for (const b of G.bolts) { const l = Math.hypot(b.vx, b.vy, b.vz); shots.push({ x: b.x, y: b.y, z: b.z, d: [b.vx / l, b.vy / l, b.vz / l], r: 6 * sc, len: 34 * sc, tint: [1.6, 1.5, 0.95], out: 0.9 }); }
      for (const d of G.debris) shots.push({ x: d.x, y: d.y, z: d.z, d: [Math.cos(d.spin), 0.3, Math.sin(d.spin)], r: d.r * sc, len: d.r * 1.3 * sc, tint: d.tint, out: 0.6 });
      for (const q of G.goo) { const l = Math.hypot(q.vx, q.vy, q.vz); shots.push({ x: q.x, y: q.y, z: q.z, d: [q.vx / l, q.vy / l, q.vz / l], r: 8 * sc, len: 10 * sc, tint: [1.02, 0.66, 1.4], out: 0.8 }); }
    }
    GFX.frame({ cam, W, H, time, trees: true, treeDist: treeDist(), orbs, ship, flames, rings: rings3d, fx, enemies, shots });
    // ---- overlay
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    drawGroundDecals(rs, time);

    drawList.length = 0;
    collectObjectives(rs, time);
    collectParticles(dt);
    drawList.sort((a, b) => b.z - a.z);
    for (const d of drawList) drawItem(d, time);
    if (live) {
      drawObjectiveMarker(rs, time);
      if (G.camMode === 'cockpit') drawCockpit(rs, time);
      if (G.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${G.flash})`; ctx.fillRect(0, 0, W, H); G.flash = Math.max(0, G.flash - dt * 1.4); }
      if (G.shake > 0) G.shake = Math.max(0, G.shake - dt);
    }
  }
  function hexRGB(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
  function drawContrails(time) {
    const T = G.trails; if (!T) return;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const side of [T.L, T.R]) {
      if (side.length < 2) continue;
      let prev = null;
      for (let i = 0; i < side.length; i++) {
        const p = side[i]; const age = G.time - p[3]; if (age > 2.6) { prev = null; continue; }
        const q = proj(p[0], p[1], p[2]); if (q.z < 3) { prev = null; continue; }
        const cur = [q.x, q.y, q.z];
        if (prev) { ctx.globalAlpha = clamp(1 - age / 2.6, 0, 1) * 0.85; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.2 * DPR, Math.min(4 * DPR, 2.2 * cam.focal / q.z));
          ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(cur[0], cur[1]); ctx.stroke(); }
        prev = cur;
      }
    }
    ctx.globalAlpha = 1;
  }
  function projZ(x, y, z) { return (x - cam.x) * cam.f[0] + (y - cam.y) * cam.f[1] + (z - cam.z) * cam.f[2]; }
  function interp(a, b, t) {
    if (!a || Math.abs(S.wrapA(b.heading - a.heading)) > 2) return b; const o = Object.assign({}, b);
    o.x = lerp(a.x, b.x, t); o.z = lerp(a.z, b.z, t); o.alt = lerp(a.alt, b.alt, t); o.bank = lerp(a.bank, b.bank, t); o.pitch = lerp(a.pitch, b.pitch, t);
    o.heading = a.heading + S.wrapA(b.heading - a.heading) * t; o.speed = lerp(a.speed, b.speed, t); return o;
  }
  function treeDist() { return (isTouch ? 4300 : 6000) * Math.min(1.4, 1 + Math.max(0, cam.y - 1500) / 3000); }
  function hazeAt(d) { return (1 - Math.exp(-d * cam.hazeK)) * 0.9; }

  function collectScenery(out) {
    const g = sceneryGrid, cx = cam.x, cz = cam.z; const treeLim = treeDist();
    const maxD = Math.max(treeLim, DRAW_DIST.tower); const r = Math.ceil(maxD / g.cell);
    const gx0 = Math.floor(cx / g.cell), gz0 = Math.floor(cz / g.cell);
    for (let gz = Math.max(0, gz0 - r); gz <= Math.min(g.n - 1, gz0 + r); gz++) for (let gx = Math.max(0, gx0 - r); gx <= Math.min(g.n - 1, gx0 + r); gx++) {
      for (const it of g.cells[gz * g.n + gx]) {
        const dx = it.x - cx, dz = it.z - cz, d2 = dx * dx + dz * dz;
        const lim = it.type === 'tree' ? treeLim : DRAW_DIST[it.type]; if (d2 > lim * lim) continue;
        const z = dx * cam.f[0] + (it.y + it.h * 0.5 - cam.y) * cam.f[1] + dz * cam.f[2]; if (z < -it.w) continue;
        const d = Math.sqrt(d2); const a = 1 - clamp((d - lim * 0.8) / (lim * 0.2), 0, 1);
        out.push({ kind: 'up', x: it.x, y: it.y - 4, z: it.z, w: it.w, h: it.h, img: it.img, col: [1, 1, 1, a] });
      }
    }
  }
  function spriteOf(it) {
    const a = art[it.type]; return a[it.v % a.length];
  }
  function drawItem(d, time) {
    if (d.kind === 'spr') return drawSprite(d);
    if (d.kind === 'ring') return drawRing(d);
    if (d.kind === 'orb') return drawOrb(d, time);
    if (d.kind === 'beacon') return drawBeacon(d, time);
    if (d.kind === 'part') return drawPart(d);
    if (d.kind === 'ship') return drawShip(d.rs, time);
  }
  function drawSprite(d) {
    const it = d.it;
    const base = proj(it.x, it.y, it.z); if (base.z < 8) return;
    const bx = base.x, by = base.y, bz = base.z;
    const top = proj(it.x, it.y + it.h, it.z); if (top.z < 8) return;
    const tx = top.x, ty = top.y;
    const hp = Math.hypot(tx - bx, ty - by); const wp = it.w * cam.focal / bz;
    if (hp < 1.5 && wp < 1.5) return;
    if (Math.max(bx, tx) + wp < 0 || Math.min(bx, tx) - wp > W || Math.max(by, ty) < -10 || Math.min(by, ty) > H + 10 + hp) return;
    const ang = Math.atan2(tx - bx, -(ty - by));
    let alpha = 1 - clamp((d.dist - d.lim * 0.78) / (d.lim * 0.22), 0, 1);
    if (it.type === 'cloud') { const dc = Math.hypot(it.x - cam.x, it.y - cam.y, it.z - cam.z); alpha *= clamp((dc - 120) / 400, 0, 1) * 0.95; }
    if (alpha <= 0.01) return;
    const img = spriteOf(it);
    const c = Math.cos(ang), s = Math.sin(ang);
    ctx.setTransform(c, s, -s, c, bx, by);
    ctx.globalAlpha = alpha;
    const yoff = it.type === 'cloud' ? hp * 0.5 : 0;
    ctx.drawImage(img, -wp / 2, -hp + yoff, wp, hp);
    const hz = hazeAt(d.dist);
    if (hz > 0.04) { ctx.globalAlpha = alpha * hz; ctx.drawImage(hazeOf(img), -wp / 2, -hp + yoff, wp, hp); }
    ctx.globalAlpha = 1; ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  function ringPts(r, n) {
    const sx = -r.nz, sz = r.nx; const pts = [];
    for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; const q = proj(r.x + sx * Math.cos(a) * r.r, r.alt + Math.sin(a) * r.r, r.z + sz * Math.cos(a) * r.r); pts.push(q.z > 4 ? [q.x, q.y, q.z] : null); }
    return pts;
  }
  function drawRing(d) {
    const r = d.r, pts = ringPts(r, 40), state = d.state;
    const zc = Math.max(10, d.z), wpx = clamp(r.r * 0.16 * cam.focal / zc, 1.5, 60);
    const col = state === 0 ? '#ffd45e' : state === 1 ? '#ffffff' : 'rgba(255,255,255,.55)';
    const pass = (lw, st) => { ctx.lineWidth = lw; ctx.strokeStyle = st; ctx.beginPath(); let pen = false; for (const p of pts) { if (!p) { pen = false; continue; } if (!pen) { ctx.moveTo(p[0], p[1]); pen = true; } else ctx.lineTo(p[0], p[1]); } ctx.stroke(); };
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const fade = state >= 2 ? 0.6 : 1; ctx.globalAlpha = fade * clamp(1 - hazeAt(d.dist || 0) * 0.6, 0.3, 1);
    pass(wpx + Math.max(3, wpx * 0.45), '#4a3d5e'); pass(wpx, col);
    if (state === 0) { ctx.globalAlpha = 0.5; pass(wpx * 0.35, '#fff6c9'); ctx.globalAlpha = 1; }
    // studs: diamonds on the next ring, dots on the following ring (shape + colour)
    if (state <= 1) for (let i = 0; i < 4; i++) {
      const p = pts[i * 10]; if (!p) continue; const s = wpx * (state === 0 ? 1.15 : 0.8);
      ctx.save(); ctx.translate(p[0], p[1]); if (state === 0) ctx.rotate(Math.PI / 4);
      ctx.beginPath(); if (state === 0) ctx.rect(-s / 2, -s / 2, s, s); else ctx.arc(0, 0, s / 2, 0, 7);
      ctx.fillStyle = state === 0 ? '#ff9ad5' : '#c9bcf7'; ctx.fill(); ctx.lineWidth = Math.max(2, s * 0.2); ctx.strokeStyle = '#4a3d5e'; ctx.stroke(); ctx.restore();
    }
    if (cam.mode === 'overhead' && pts[10] && d.num) { const c = proj(r.x, r.alt, r.z); txt(String(d.num), c.x, c.y, 15 * DPR, state === 0 ? '#ffd45e' : '#fff'); }
    ctx.globalAlpha = 1;
  }
  function txt(s, x, y, size, fill) {
    ctx.font = `900 ${size}px ui-rounded, "SF Pro Rounded", Nunito, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = size * 0.28; ctx.strokeStyle = '#4a3d5e'; ctx.strokeText(s, x, y); ctx.fillStyle = fill || '#fff'; ctx.fillText(s, x, y);
  }
  function drawOrb(d, time) {
    const o = d.o, bob = Math.sin(time * 2 + d.i) * 6;
    const q = proj(o[0], o[2] + bob, o[1]); if (q.z < 5) return;
    const s = 40 * cam.focal / q.z; if (s < 1) return;
    ctx.globalAlpha = 1 - clamp((d.dist - 3500) / 1500, 0, 1);
    ctx.drawImage(art.orb, q.x - s, q.y - s, s * 2, s * 2); ctx.globalAlpha = 1;
  }
  function drawBeacon(d, time) {
    const b = d.b;
    const by = S.groundAt(b.x, b.z); const q0 = proj(b.x, by, b.z); if (q0.z < 6) return; const x0 = q0.x, y0 = q0.y, z0 = q0.z;
    const q1 = proj(b.x, by + b.h, b.z); if (q1.z < 6) return;
    const w = Math.max(3, 34 * cam.focal / z0);
    const ang = Math.atan2(q1.x - x0, -(q1.y - y0)); const hp = Math.hypot(q1.x - x0, q1.y - y0);
    ctx.save(); ctx.translate(x0, y0); ctx.rotate(ang);
    const g = ctx.createLinearGradient(0, 0, 0, -hp); g.addColorStop(0, b.color + 'cc'); g.addColorStop(1, b.color + '00');
    ctx.fillStyle = g; ctx.fillRect(-w / 2, -hp, w, hp);
    // chevrons pointing down (shape cue)
    const ch = Math.max(6, w * 0.9);
    for (let i = 0; i < 3; i++) { const y = -((time * 0.6 + i / 3) % 1) * hp * 0.6 - ch; ctx.globalAlpha = 0.9 - i * 0.15;
      ctx.beginPath(); ctx.moveTo(-ch, y - ch * 0.6); ctx.lineTo(0, y); ctx.lineTo(ch, y - ch * 0.6); ctx.lineWidth = Math.max(2, ch * 0.35); ctx.strokeStyle = '#4a3d5e'; ctx.stroke(); ctx.lineWidth = Math.max(1, ch * 0.18); ctx.strokeStyle = '#fff'; ctx.stroke(); }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  function drawPart(d) {
    const p = d.p; const q = proj(p.x, p.y, p.z); if (q.z < 3) return;
    const k = p.life / p.max; const s = p.size * (p.kind ? 1 : 1.6 - k * 0.6) * cam.focal / q.z; if (s < 0.4) return;
    ctx.globalAlpha = clamp(k * 1.2, 0, 1) * (p.kind ? 1 : 0.75) * clamp((q.z - 20) / 50, 0, 1); if (ctx.globalAlpha <= 0.01) { ctx.globalAlpha = 1; return; }
    ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(q.x, q.y, s, 0, 7); ctx.fill();
    if (p.kind && s > 3) { ctx.lineWidth = Math.max(1, s * 0.18); ctx.strokeStyle = 'rgba(74,61,94,.6)'; ctx.stroke(); }
    ctx.globalAlpha = 1;
  }
  function collectParticles(dt) {
    for (const p of PARTS) {
      if (!p.on) continue;
      if (G.screen === 'play' && !G.paused) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.kind) { p.vx *= 0.97; p.vy = p.vy * 0.97 - 10 * dt; p.vz *= 0.97; } }
      if (p.life <= 0) { p.on = false; continue; }
      const z = projZ(p.x, p.y, p.z); if (z < 3) continue;
      drawList.push({ z, kind: 'part', p });
    }
  }
  function collectObjectives(rs, time) {
    if (!G.running || !rs) return;

    if (G.tut) {
      const t = G.tut;
      if (t.step === 0) drawList.push({ z: projZ(t.marker.x, 200, t.marker.z), kind: 'beacon', b: { x: t.marker.x, z: t.marker.z, h: 700, color: '#ff9ad5' } });

    }
    const tg = currentTarget();
    if (tg && tg.kind === 'pad') drawList.push({ z: projZ(tg.x, 150, tg.z), kind: 'beacon', b: { x: tg.x, z: tg.z, h: 650, color: '#9ff0c6' } });
    if (G.waypoint) drawList.push({ z: projZ(G.waypoint.x, 150, G.waypoint.z), kind: 'beacon', b: { x: G.waypoint.x, z: G.waypoint.z, h: 500, color: '#c6b5ff' } });
  }
  function drawDisc(x, z, r, fill, stroke, lw, n) {
    n = n || 36; ctx.beginPath(); let started = false, ok = true;
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; const q = proj(px, S.groundAt(px, pz) + 12, pz); if (q.z < 4) { ok = false; break; } if (!started) { ctx.moveTo(q.x, q.y); started = true; } else ctx.lineTo(q.x, q.y); }
    if (!ok) return;
    ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.stroke(); }
  }
  function drawGroundDecals(rs, time) {
    // landing pads that are not painted on the map art
    for (const p of DATA.pads) {
      const dist = Math.hypot(p.x - cam.x, p.z - cam.z); if (dist > 9000) continue;
      const zf = projZ(p.x, 0, p.z); if (zf < -p.r) continue;

    }
    const tg = G.running ? currentTarget() : null;
    if (tg && tg.kind === 'pad') { const k = 0.5 + 0.5 * Math.sin(time * 4); drawDisc(tg.x, tg.z, tg.pad.r + 18, null, `rgba(255,255,255,${0.5 + k * 0.5})`, 4 * DPR); drawDisc(tg.x, tg.z, tg.pad.r + 40, null, `rgba(159,240,198,${0.4 + k * 0.4})`, 5 * DPR); }
    if (G.running && G.nearPad && !(tg && tg.pad === G.nearPad)) drawDisc(G.nearPad.x, G.nearPad.z, G.nearPad.r + 18, null, 'rgba(255,255,255,.7)', 3 * DPR);
  }
  function drawShip(rs, time) {
    if (G.crash) return;
    if (G.prot > 0 && Math.floor(time * 10) % 2 === 0) return;
    const v = shipViewFor(); const s = G.s;
    const q = proj(rs.x, rs.alt, rs.z); if (q.z < 3) return;
    const sx = q.x, sy = q.y, sz = q.z;
    const len = 30 * Math.max(v.w, v.h) / 600; const wW = 30 * v.w / 600;
    const px = wW * cam.focal / sz;
    if (cam.mode === 'overhead') {
      const hh = len * cam.focal / sz * (v.h / Math.max(v.w, v.h)) * (Math.max(v.w, v.h) / v.h);
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(rs.heading);
      const scale = (30 * cam.focal / sz) / Math.max(v.w, v.h) * 3.2;
      ctx.drawImage(v.top, -v.w * scale / 2, -v.h * scale / 2, v.w * scale, v.h * scale);
      ctx.restore(); return;
    }
    const rel = rs.bank - cam.roll;
    const spr = rs.bank > 15 * D ? v.right : rs.bank < -15 * D ? v.left : v.rear;
    const hpx = px * spr.height / spr.width;
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(rel * 0.75);
    // engine glow
    const nz = NOZZLES[G.ship.id];
    ctx.globalCompositeOperation = 'lighter';
    for (const n of nz) {
      const gx = (n[0] - 0.5) * px, gy = (n[1] * 0.5 - 0.25) * px * v.h / v.w + hpx * 0.05;
      const rad = px * (s.boosting ? 0.22 : 0.13) * (1 + Math.sin(time * 30) * 0.08);
      const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, rad); const tc = trailColor(Math.floor(time * 8));
      g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.4, tc); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(gx, gy, rad, 0, 7); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(spr, -px / 2, -hpx / 2, px, hpx);
    ctx.restore();
  }

  // objective marker (on-screen diamond or edge arrow), always drawn above scenery
  function drawObjectiveMarker(rs, time) {
    const targets = [];
    const tg = currentTarget(); if (tg) targets.push(Object.assign({ main: true }, tg));
    if (G.waypoint) targets.push({ x: G.waypoint.x, z: G.waypoint.z, alt: 120, kind: 'way', label: 'Waypoint' });
    const dashTop = G.camMode === 'cockpit' && cockpitCache ? cockpitCache.top : H;
    for (const t of targets) {
      const q = proj(t.x, (t.alt || 0) + (t.kind === 'pad' ? 60 : t.kind === 'ring' ? C.RING_R + 30 : 60), t.z);
      const dist = Math.hypot(t.x - rs.x, t.z - rs.z, (t.alt || 0) - rs.alt);
      const col = t.main ? (t.kind === 'pad' ? '#9ff0c6' : '#ffd45e') : '#c6b5ff';
      const m = 40 * DPR;
      const on = q.z > 5 && q.x > m && q.x < W - m && q.y > m && q.y < dashTop - m;
      const label = (t.main ? '' : '◆ ') + Math.round(dist) + ' m';
      if (on) {
        const s = 11 * DPR, y = q.y - s * 1.5 + Math.sin(time * 4) * 3 * DPR;
        ctx.save(); ctx.translate(q.x, y);
        ctx.beginPath(); if (t.kind === 'pad') { ctx.moveTo(-s, -s); ctx.lineTo(s, -s); ctx.lineTo(0, s * 0.6); ctx.closePath(); } else if (t.kind === 'way') { ctx.arc(0, 0, s * 0.8, 0, 7); } else { ctx.moveTo(0, -s); ctx.lineTo(s, 0); ctx.lineTo(0, s); ctx.lineTo(-s, 0); ctx.closePath(); }
        ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 3 * DPR; ctx.strokeStyle = '#4a3d5e'; ctx.stroke(); ctx.restore();
        txt(label, q.x, y - s * 2, 12 * DPR, '#fff');
      } else {
        // edge arrow
        let ax = P.cx, ay = P.cy; if (q.z < 0) { ax = P.cx; ay = P.cy; if (Math.abs(ax) < 1e-3) ax = 1e-3; }
        const ang = Math.atan2(-ay, ax); const ex = W * 0.42, ey = Math.min(H * 0.38, (dashTop - H * 0.08) / 2);
        const cy0 = Math.min(H / 2, dashTop / 2 + H * 0.04);
        const px = W / 2 + Math.cos(ang) * ex, py = cy0 + Math.sin(ang) * ey;
        const s = 16 * DPR;
        ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
        ctx.beginPath(); ctx.moveTo(s * 1.2, 0); ctx.lineTo(-s * 0.7, -s * 0.85); ctx.quadraticCurveTo(-s * 0.3, 0, -s * 0.7, s * 0.85); ctx.closePath();
        ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 3 * DPR; ctx.strokeStyle = '#4a3d5e'; ctx.stroke(); ctx.restore();
        txt(label, px - Math.cos(ang) * s * 2.4, py - Math.sin(ang) * s * 2.4, 11 * DPR, '#fff');
      }
    }
  }

  // cockpit overlay with live instruments
  function drawCockpit(rs, time) {
    if (!cockpitCache || cockpitCache.ship !== G.ship.id || cockpitCache.touch !== useTouchUI()) {
      cockpitCache = Object.assign(ART.cockpit(W, H, G.ship, useTouchUI()), { ship: G.ship.id, touch: useTouchUI() });
    }
    const ck = cockpitCache, g = ck.g, u = g.u, s = G.s;
    ctx.drawImage(ck.canvas, 0, 0);
    const INK = '#4a3d5e';
    if (G.prot > 0 && Math.floor(time * 6) % 2 === 0) { ctx.fillStyle = 'rgba(255,240,250,.12)'; ctx.fillRect(0, 0, W, H); }
    const needle = (cx, cy, r, a, col) => { ctx.save(); ctx.translate(cx, cy); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(-r * 0.12, 0); ctx.lineTo(0, -r * 0.82); ctx.lineTo(r * 0.12, 0); ctx.closePath(); ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 2 * u; ctx.strokeStyle = INK; ctx.stroke(); ctx.restore(); ctx.beginPath(); ctx.arc(cx, cy, r * 0.12, 0, 7); ctx.fillStyle = INK; ctx.fill(); };
    const ticks = (cx, cy, r, n, a0, a1) => { ctx.strokeStyle = INK; ctx.lineWidth = 2 * u; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; ctx.beginPath(); ctx.moveTo(cx + Math.sin(a) * r * 0.78, cy - Math.cos(a) * r * 0.78); ctx.lineTo(cx + Math.sin(a) * r * 0.92, cy - Math.cos(a) * r * 0.92); ctx.stroke(); } };
    const label = (t, x, y, sz, col) => { ctx.font = `900 ${sz}px ui-rounded, "SF Pro Rounded", Nunito, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = col || INK; ctx.fillText(t, x, y); };
    const A0 = -135 * D, A1 = 135 * D;
    // speed (with throttle setting tick)
    { const [cx, cy, r] = g.speed; ticks(cx, cy, r, 10, A0, A1);
      const ta = A0 + (A1 - A0) * clamp(s.throttle / 250, 0, 1); ctx.beginPath(); ctx.arc(cx + Math.sin(ta) * r * 0.85, cy - Math.cos(ta) * r * 0.85, r * 0.09, 0, 7); ctx.fillStyle = '#ff9ad5'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.5 * u; ctx.stroke();
      needle(cx, cy, r, A0 + (A1 - A0) * clamp(rs.speed / 250, 0, 1), s.boosting ? '#ff9ad5' : '#7fc8f2');
      label(Math.round(rs.speed * C.JET), cx, cy + r * 0.45, r * 0.32); label('SPEED', cx, cy - r * 0.38, r * 0.17); }
    // altitude above ground
    { const [cx, cy, r] = g.alt; ticks(cx, cy, r, 9, A0, A1);
      const under = S.topNear(obsGrid, rs.x, rs.z, 0); const agl = Math.max(0, rs.alt - under);
      needle(cx, cy, r, A0 + (A1 - A0) * clamp(agl / 1800, 0, 1), agl < 60 ? '#ffb39a' : '#9ff0c6');
      label(Math.round(agl), cx, cy + r * 0.45, r * 0.32); label('ALT', cx, cy - r * 0.38, r * 0.17); }
    // artificial horizon
    { const [cx, cy, r] = g.horizon;
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.clip();
      ctx.translate(cx, cy); ctx.rotate(-rs.bank); const off = clamp(rs.pitch / (30 * D), -1, 1) * r * 0.8;
      ctx.fillStyle = '#9fdcf7'; ctx.fillRect(-r * 2, -r * 2 + off, r * 4, r * 2); ctx.fillStyle = '#a8e08a'; ctx.fillRect(-r * 2, off, r * 4, r * 2);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5 * u; ctx.beginPath(); ctx.moveTo(-r, off); ctx.lineTo(r, off); ctx.stroke();
      ctx.lineWidth = 1.5 * u; for (let i = -2; i <= 2; i++) { if (!i) continue; ctx.beginPath(); ctx.moveTo(-r * 0.2, off - i * r * 0.27); ctx.lineTo(r * 0.2, off - i * r * 0.27); ctx.stroke(); }
      ctx.restore();
      ctx.strokeStyle = INK; ctx.lineWidth = 4 * u; ctx.beginPath(); ctx.moveTo(cx - r * 0.55, cy); ctx.lineTo(cx - r * 0.18, cy); ctx.lineTo(cx, cy + r * 0.12); ctx.lineTo(cx + r * 0.18, cy); ctx.lineTo(cx + r * 0.55, cy); ctx.stroke();
      ctx.strokeStyle = '#ffd45e'; ctx.lineWidth = 2 * u; ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.lineWidth = 4 * u; ctx.strokeStyle = INK; ctx.stroke(); }
    // heading compass
    { const [cx, cy, r] = g.heading;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(-rs.heading);
      const L = ['N', 'E', 'S', 'W'];
      for (let i = 0; i < 12; i++) { const a = i * 30 * D; ctx.save(); ctx.rotate(a); ctx.strokeStyle = INK; ctx.lineWidth = 2 * u; ctx.beginPath(); ctx.moveTo(0, -r * 0.92); ctx.lineTo(0, -r * (i % 3 ? 0.82 : 0.74)); ctx.stroke();
        if (i % 3 === 0) { label(L[i / 3], 0, -r * 0.56, r * 0.24, i === 0 ? '#e5679f' : INK); } ctx.restore(); }
      ctx.restore();
      ctx.beginPath(); ctx.moveTo(cx, cy - r * 0.98); ctx.lineTo(cx - r * 0.1, cy - r * 0.8); ctx.lineTo(cx + r * 0.1, cy - r * 0.8); ctx.closePath(); ctx.fillStyle = '#ffd45e'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.5 * u; ctx.stroke();
      const hd = ((rs.heading / D) % 360 + 360) % 360; label(String(Math.round(hd)).padStart(3, '0') + '°', cx, cy + r * 0.12, r * 0.26); }
    // navigation display (heading-up)
    { const [cx, cy, r] = g.nav; const range = 3000;
      ctx.save(); ctx.beginPath(); ctx.roundRect(cx - r, cy - r, r * 2, r * 2, 12 * u); ctx.clip();
      ctx.strokeStyle = 'rgba(74,61,94,.25)'; ctx.lineWidth = 1.5 * u; ctx.beginPath(); ctx.arc(cx, cy, r * 0.5, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
      const toN = (x, z) => { const dx = x - rs.x, dz = z - rs.z; const c = Math.cos(-rs.heading), s2 = Math.sin(-rs.heading); const rx = dx * c - dz * s2, rz = dx * s2 + dz * c; return [cx + rx / range * r, cy + rz / range * r]; };
      const dot = (x, z, col, sz, shape) => { let [px, py] = toN(x, z); const dd = Math.hypot(px - cx, py - cy); if (dd > r * 0.95) { px = cx + (px - cx) / dd * r * 0.92; py = cy + (py - cy) / dd * r * 0.92; }
        ctx.beginPath(); if (shape === 'd') { ctx.moveTo(px, py - sz); ctx.lineTo(px + sz, py); ctx.lineTo(px, py + sz); ctx.lineTo(px - sz, py); ctx.closePath(); } else ctx.arc(px, py, sz, 0, 7); ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 1.5 * u; ctx.strokeStyle = INK; ctx.stroke(); };
      for (const p of DATA.pads) dot(p.x, p.z, '#ffd9b5', 3.5 * u);
      if (G.mission && (G.mission.kind === 'free' || G.mission.kind === 'delivery')) DATA.orbs.forEach((o, i) => { if (!save.orbs.includes(i) && Math.hypot(o[0] - rs.x, o[1] - rs.z) < range) dot(o[0], o[1], '#bff7e2', 2.5 * u); });
      if (G.waypoint) dot(G.waypoint.x, G.waypoint.z, '#c6b5ff', 5 * u, 'd');
      const tg = currentTarget(); if (tg) dot(tg.x, tg.z, tg.kind === 'pad' ? '#9ff0c6' : '#ffd45e', 6 * u, 'd');
      ctx.restore();
      ctx.beginPath(); ctx.moveTo(cx, cy - 7 * u); ctx.lineTo(cx + 5 * u, cy + 5 * u); ctx.lineTo(cx - 5 * u, cy + 5 * u); ctx.closePath(); ctx.fillStyle = '#ff9ad5'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.5 * u; ctx.stroke();
      label('NAV', cx, cy + r * 0.8, r * 0.17); }
    // boost: rainbow pill
    { const [cx, cy, hw, hh] = g.boost; const f = s.boost / C.BOOST_S;
      ctx.save(); ctx.beginPath(); ctx.roundRect(cx - hw, cy - hh, hw * 2, hh * 2, hh); ctx.fillStyle = '#fff'; ctx.fill(); ctx.clip();
      const gr = ctx.createLinearGradient(cx - hw, 0, cx + hw, 0); RAINBOW.forEach((c, i) => gr.addColorStop(i / (RAINBOW.length - 1), c));
      ctx.fillStyle = gr; ctx.globalAlpha = s.boostLock ? 0.45 : 1; ctx.fillRect(cx - hw, cy - hh, hw * 2 * f, hh * 2); ctx.restore();
      ctx.beginPath(); ctx.roundRect(cx - hw, cy - hh, hw * 2, hh * 2, hh); ctx.lineWidth = 3 * u; ctx.strokeStyle = INK; ctx.stroke();
      label(s.boostLock ? 'RECHARGING' : 'BOOST', cx, cy - hh * 2.1, hh * 1.1); }
  }

  // ------------------------------------------------------------------ HUD (DOM)
  const hudCache = {};
  function setText(id, t) { if (hudCache[id] !== t) { hudCache[id] = t; $(id).textContent = t; } }
  function setHTML(id, t) { if (hudCache[id] !== t) { hudCache[id] = t; $(id).innerHTML = t; } }
  function show(id, on) { const k = id + ':v'; if (hudCache[k] !== on) { hudCache[k] = on; $(id).classList.toggle('hidden', !on); } }

  // crosshair: shows where the blasters will go; snaps to a Gloomling when the aim assist has one
  function aimTarget(s, f, range) {
    let best = 0.95, t = null;
    for (const e of G.enemies || []) { const dx = e.x - s.x, dy = e.y - s.alt, dz = e.z - s.z, d = Math.hypot(dx, dy, dz); if (d > range) continue;
      const c = (dx * f[0] + dy * f[1] + dz * f[2]) / d; if (c > best) { best = c; t = e; } }
    return t;
  }
  function updateCrosshair() {
    const xh = $('xhair'), xl = $('xlock'), s = G.s;
    const on = G.screen === 'play' && s && s.mode === 'fly' && !G.crash && blastersOn();
    if (!on) { xh.style.display = 'none'; xl.style.display = 'none'; return; }
    const f = shipFwd(s), t = aimTarget(s, f, 2400);
    let x, y, z;
    if (t) { x = t.x; y = t.y; z = t.z; } else { const D = G.camMode === 'overhead' ? 700 : 1100; x = s.x + f[0] * D; y = s.alt + f[1] * D; z = s.z + f[2] * D; }
    const p = proj(x, y, z), el = t ? xl : xh, other = t ? xh : xl;
    other.style.display = 'none';
    if (p.z <= 0.01) { el.style.display = 'none'; return; }
    const sz = t ? 58 : 48;
    el.style.display = 'block'; el.style.transform = `translate(${(p.x / DPR - sz / 2).toFixed(1)}px,${(p.y / DPR - sz / 2).toFixed(1)}px)`;
  }
  function updateHUD() {
    updateCrosshair();
    const m = G.mission, s = G.s; if (!m || !s) return;
    let obj = '';
    if (m.kind === 'free') obj = `Free Flight — landmarks ${save.discoveries.length}/${DATA.landmarks.length} · orbs ${save.orbs.length}/${DATA.orbs.length} · Gloomlings ${save.pops || 0}`;
    else if (m.kind === 'checkpoint' || m.kind === 'trial') obj = G.ringIdx < G.rings.length ? `Fly through ring ${G.ringIdx + 1} of ${G.rings.length}` : 'Route complete!';
    else if (m.kind === 'tutorial') obj = G.tut.step < 6 ? `First Flight ${G.tut.step + 1}/6 — ${TUT_TEXT[G.tut.step]}` : 'First Flight complete!';
    else if (m.kind === 'delivery') {
      const ph = G.phase, d = ph.d;
      obj = ph.stage === 'pickup' ? `Land at ${padById(d.from).name} to collect ${d.cargo.toLowerCase()}` : ph.stage === 'loading' ? `Loading ${d.cargo.toLowerCase()}…` :
        ph.stage === 'deliver' ? (s.mode === 'landed' ? `Take off (E / LAND) and fly to ${padById(d.to).name}` : `Deliver ${d.cargo.toLowerCase()} to ${padById(d.to).name}`) : 'Delivered!';
    }
    setText('objective', obj);
    const timed = m.kind === 'trial' || m.kind === 'checkpoint' || m.kind === 'delivery';
    show('timer', timed); if (timed) setText('timer', fmt(G.time + G.penalty) + (m.kind === 'trial' && MED[m.route] ? `  🥇 ${fmt(MED[m.route].gold)}` : ''));
    show('skipTut', m.kind === 'tutorial');
    show('warn', s.warn > 0.05 && !G.crash);
    if (s.warn > 0.6 && !G.warnOn) { G.warnOn = true; AU.sfx('warn'); } if (s.warn < 0.3) G.warnOn = false;
    let pr = G.prompt, info = G.promptInfo;
    if (s.mode === 'landed') { pr = G.phase && G.phase.stage === 'loading' ? 'Loading cargo…' : (useTouchUI() ? 'Tap LAND to take off' : 'Press E to take off'); info = false; }
    if (G.crash) pr = '';
    show('prompt', !!pr); if (pr) { setText('prompt', pr); $('prompt').classList.toggle('info', !!info); }
    const ro = G.camMode !== 'cockpit'; show('readout', ro);
    if (ro) { setText('roSpd', `SPD ${Math.round(s.speed * C.JET)}`); setText('roAlt', `ALT ${Math.round(s.alt)}`); setText('roBst', `BOOST ${Math.round(s.boost / C.BOOST_S * 100)}%`); if (combatOn()) setText('roShd', 'SHIELD ' + '●'.repeat(Math.max(0, G.shield)) + '○'.repeat(Math.max(0, COMBAT.SHIELD - G.shield))); show('roShd', combatOn()); }
    $('prompt').style.bottom = G.camMode === 'cockpit' ? `calc(${useTouchUI() ? 25 : 28}vh + 12px)` : 'calc(90px + var(--sab))';
    setText('hbMute', save.settings.muted ? '🔇' : '🔊');
    { const t = useTouchUI(), m = save.settings.mouse, v = G.camMode;
      const other = v === 'overhead' ? 'COCKPIT VIEW' : 'OVERHEAD';
      const hint = t ? `STICK TO STEER · HOLD FIRE TO SHOOT · ROLL BUTTON · HOLD BOOST · CAM TO SWITCH VIEW` :
        !m ? `A/D TURN · W/S CLIMB · Q ROLL · SHIFT THRUSTERS · SPACE FOR ${other}` :
        v === 'overhead' ? `MOVE TO STEER · W/S OR WHEEL TO CLIMB · RIGHT-CLICK OR X TO SHOOT · CLICK TO ROLL · HOLD FOR THRUSTERS · SPACE FOR COCKPIT VIEW` :
        `POINT TO TURN, CLIMB AND DIVE · RIGHT-CLICK OR X TO SHOOT · CLICK TO ROLL · HOLD FOR THRUSTERS · SPACE FOR OVERHEAD`;
      setText('hint', hint); $('hint').classList.toggle('top', v === 'cockpit' || t);
      // controls hint shows briefly at the start and after a view change, then gets out of the way
      if (hudCache.hintView !== v) { hudCache.hintView = v; G.hintAt = performance.now(); }
      $('hint').classList.toggle('gone', performance.now() - (G.hintAt || 0) > 6000); }
    // touch
    show('touch', useTouchUI()); $('hud').classList.toggle('touchui', useTouchUI()); show('readout', ro && !useTouchUI() || ro);
    if (useTouchUI()) {
      $('throttleFill').style.height = `calc(${((s.throttle - C.MIN) / (C.MAX - C.MIN) * 100).toFixed(1)}% - 8px + 8px)`;
      $('tbLand').textContent = s.mode === 'landed' ? 'TAKE OFF' : 'LAND'; $('tbLand').classList.toggle('on', G.landOk || s.mode === 'landed');
    }
  }

  // ------------------------------------------------------------------ screens
  const SCREENS = ['loading', 'title', 'ships', 'modes', 'missions', 'map', 'pause', 'results', 'settings'];
  let settingsReturn = 'title', mapReturn = 'pause';
  function showScreen(name) {
    G.screen = name;
    for (const s of SCREENS) $('scr-' + s).classList.toggle('hidden', s !== name);
    $('hud').classList.toggle('hidden', !(name === 'play'));
    if (name === 'play') { G.paused = false; lastT = performance.now(); acc = 0; }
    if (name === 'ships') buildShips(); if (name === 'modes') buildModes(); if (name === 'settings') buildSettings(); if (name === 'map') buildMap();
    keys.clear(); touch.boost = false;
  }
  function pause() { if (G.screen !== 'play' || G.finished) return; G.paused = true; AU.sfx('pause'); showScreen('pause'); }
  function resume() { AU.sfx('resume'); showScreen('play'); }
  function showResults() {
    const r = G.results; showScreen('results'); G.running = true;
    brandText($('rTitle'), r.title);
    let html = r.medal ? `<div style="font-size:2.4rem">${{ gold: '🥇', silver: '🥈', bronze: '🥉' }[r.medal]}</div><div><b>${r.medal[0].toUpperCase() + r.medal.slice(1)} medal!</b></div>` : '';
    html += r.lines.map((l) => `<div>${l}</div>`).join('');
    $('rBody').innerHTML = html;
    const nx = nextMission(); $('rNext').classList.toggle('hidden', !nx);
  }
  function nextMission() {
    const m = G.mission; if (!m) return null;
    if (m.kind === 'tutorial') return { kind: 'checkpoint', route: ROUTES[0].id };
    if (m.kind === 'checkpoint' || m.kind === 'trial') { const i = ROUTES.findIndex((r) => r.id === m.route); if (ROUTES[i + 1] && routeUnlocked(i + 1)) return { kind: m.kind, route: ROUTES[i + 1].id }; return null; }
    if (m.kind === 'delivery') { const i = DATA.deliveries.findIndex((d) => d.id === m.delivery); if (DATA.deliveries[i + 1]) return { kind: 'delivery', delivery: DATA.deliveries[i + 1].id }; }
    return null;
  }
  function toMenu() { G.running = false; G.mission = null; G.s = null; G.prev = null; AU.engine(false, 0, 0, false); showScreen('title'); }

  function buildShips() {
    const grid = $('shipGrid'); grid.innerHTML = '';
    for (const sh of S.SHIPS) {
      if (sh.hidden) continue;
      const v = shipViews[sh.id];
      const card = document.createElement('div'); card.className = 'card' + (save.ship === sh.id ? ' sel' : '');
      const src = 'ships/card_' + sh.id + '.png';
      const bar = (n, v2) => `<span>${n}</span><span class="bar"><i style="width:${Math.round(clamp(v2, 0, 1) * 100)}%"></i></span>`;
      card.innerHTML = `<img alt="${sh.name}" src="${src}"><b>${sh.name}</b> <div class="small"><span class="tag" style="background:var(--mint)">${sh.role}</span></div><div class="small muted">${sh.blurb}</div>
        <div class="bars">${bar('Speed', (sh.speed - 0.9) / 0.2)}${bar('Turning', (sh.turn - 0.8) / 0.4)}${bar('Climb', (sh.climb - 0.8) / 0.4)}${bar('Stability', (sh.settle - 0.7) / 0.8)}</div>
        <button class="pick" aria-label="Select ${sh.name}"></button>`;
      card.querySelector('.pick').onclick = () => { save.ship = sh.id; persist(); AU.sfx('select'); buildShips(); };
      grid.appendChild(card);
    }
  }
  let modeKind = 'checkpoint';
  function buildModes() {
    const grid = $('modeGrid'); grid.innerHTML = '';
    const golds = Object.values(save.medals).filter((m) => m === 'gold').length;
    const modes = [
      { k: 'tutorial', name: 'First Flight', desc: 'A quick guided lesson: turning, climbing, boost, cameras and landing.', tag: save.tutorialDone ? 'Done ✓' : 'Recommended' },
      { k: 'free', name: 'Free Flight', desc: `Explore without a timer. Landmarks ${save.discoveries.length}/${DATA.landmarks.length}, orbs ${save.orbs.length}/${DATA.orbs.length}.` },
      { k: 'checkpoint', name: 'Checkpoint Run', desc: `Fly every ring in order. ${ROUTES.filter((r) => save.completed[r.id]).length}/${ROUTES.length} routes cleared.` },
      { k: 'trial', name: 'Time Trial', desc: `Race a route for medals. ${Object.keys(save.medals).length} medals, ${golds} gold.` },
      { k: 'delivery', name: 'Delivery', desc: `Collect cargo at one pad and land it at another. ${save.deliveries.length}/${DATA.deliveries.length} done.` },
    ];
    for (const md of modes) {
      const c = document.createElement('div'); c.className = 'card';
      c.innerHTML = `<b style="font-size:1.1rem">${md.name}</b> ${md.tag ? `<span class="tag">${md.tag}</span>` : ''}<div class="small muted">${md.desc}</div><button class="pick" aria-label="${md.name}"></button>`;
      c.querySelector('.pick').onclick = () => { AU.start(); AU.sfx('click'); if (md.k === 'free') startMission({ kind: 'free' }); else if (md.k === 'tutorial') startMission({ kind: 'tutorial' }); else { modeKind = md.k; buildMissions(); showScreen('missions'); } };
      grid.appendChild(c);
    }
  }
  function buildMissions() {
    const grid = $('missionGrid'); grid.innerHTML = '';
    if (modeKind === 'delivery') {
      brandText($('msTitle'), 'Deliveries');
      DATA.deliveries.forEach((d, i) => {
        const c = document.createElement('div'); c.className = 'card'; const done = save.deliveries.includes(d.id); const pb = save.pbs['del_' + d.id];
        c.innerHTML = `<b>${i + 1}. ${d.cargo}</b> ${done ? '<span class="tag" style="background:var(--mint)">Done ✓</span>' : ''}<div class="small">${padById(d.from).name} → ${padById(d.to).name}</div><div class="small muted">Best: ${fmt(pb)}</div><button class="pick" aria-label="${d.cargo}"></button>`;
        c.querySelector('.pick').onclick = () => startMission({ kind: 'delivery', delivery: d.id });
        grid.appendChild(c);
      });
      return;
    }
    brandText($('msTitle'), modeKind === 'trial' ? 'Time Trial routes' : 'Checkpoint Run routes');
    ROUTES.forEach((r, i) => {
      const ok = routeUnlocked(i); const c = document.createElement('div'); c.className = 'card'; if (!ok) c.style.opacity = .6;
      const med = save.medals[r.id]; const pb = save.pbs[(modeKind === 'trial' ? 'trial_' : 'run_') + r.id];
      const n = DATA.routes[r.id].rings.length;
      c.innerHTML = `<b>${r.name}</b> <span class="tag">${r.diff}</span> ${med ? `<span class="medal ${med}">${med[0].toUpperCase()}</span>` : ''}
        <div class="small">${r.region} · ${n} rings</div><div class="small muted">${r.focus}</div>
        <div class="small">${ok ? `Best: ${fmt(pb)}${modeKind === 'trial' ? ` · Gold ${fmt(MED[r.id].gold)}` : ''}` : `<span class="lockmsg">🔒 Clear ${ROUTES[i - 1].name} to unlock</span>`}</div>
        <button class="pick" aria-label="${r.name}" ${ok ? '' : 'disabled'}></button>`;
      if (ok) c.querySelector('.pick').onclick = () => startMission({ kind: modeKind, route: r.id });
      grid.appendChild(c);
    });
  }
  function buildSettings() {
    const st = save.settings, g = $('setGrid'); g.innerHTML = '';
    const tog = (label, key, after) => { const l = document.createElement('span'); l.textContent = label; const b = document.createElement('button'); b.className = 'tog'; b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', String(!!st[key])); b.setAttribute('aria-label', label);
      b.onclick = () => { st[key] = !st[key]; b.setAttribute('aria-checked', String(!!st[key])); persist(); AU.apply(); AU.sfx('toggle'); if (after) after(); }; g.append(l, b); };
    const rng = (label, key, min, max, stepv) => { const l = document.createElement('span'); l.textContent = label; const r = document.createElement('input'); r.type = 'range'; r.min = min; r.max = max; r.step = stepv; r.value = st[key]; r.setAttribute('aria-label', label);
      r.oninput = () => { st[key] = parseFloat(r.value); AU.apply(); }; r.onchange = () => persist(); g.append(l, r); };
    tog('Invert vertical input', 'invert');
    rng('Steering sensitivity', 'steer', 0.5, 1.6, 0.05);
    tog('Mouse steering (move mouse from centre)', 'mouse');
    rng('Touch sensitivity', 'touch', 0.5, 1.6, 0.05);
    { const l = document.createElement('span'); l.textContent = 'Touch controls'; const s = document.createElement('select'); s.setAttribute('aria-label', 'Touch controls');
      for (const [v, t] of [['auto', 'Automatic'], ['on', 'Always show'], ['off', 'Hide']]) { const o = document.createElement('option'); o.value = v; o.textContent = t; s.appendChild(o); }
      s.value = st.touchControls; s.onchange = () => { st.touchControls = s.value; persist(); cockpitCache = null; }; g.append(l, s); }
    rng('Music volume', 'music', 0, 1, 0.05);
    rng('Effects volume', 'fx', 0, 1, 0.05);
    tog('Mute all audio', 'muted');
    tog('Reduced motion', 'reducedMotion', () => document.body.classList.toggle('rm', st.reducedMotion));
    tog('Camera shake', 'shake');
  }

  // world map
  function buildMap() {
    $('mapClose').textContent = mapReturn === 'play' ? 'Back to flying' : 'Close map';
    const cv = $('mapCanvas'), rect = cv.getBoundingClientRect(); const dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = Math.max(10, Math.round(rect.width * dpr)); cv.height = Math.max(10, Math.round(rect.height * dpr));
    drawMap();
    const s = $('mapStats'); s.innerHTML = `Landmarks: <b>${save.discoveries.length}/${DATA.landmarks.length}</b> · Orbs: <b>${save.orbs.length}/${DATA.orbs.length}</b>`;
    $('mapList').innerHTML = DATA.landmarks.map((l) => save.discoveries.includes(l.id) ? `★ ${l.name}` : '<span class="muted">? Undiscovered</span>').join('<br>');
  }
  function drawMap() {
    const cv = $('mapCanvas'), x = cv.getContext('2d'), M = cv.width, k = M / W0;
    x.fillStyle = '#7d7efb'; x.fillRect(0, 0, M, M);
    for (const m of MAPS) { const img = IMG.maps[m.id]; if (img) x.drawImage(img, m.col * M / 2, m.row * M / 2, M / 2, M / 2); }
    x.strokeStyle = 'rgba(74,61,94,.25)'; x.setLineDash([6, 6]); x.beginPath(); x.moveTo(M / 2, 0); x.lineTo(M / 2, M); x.moveTo(0, M / 2); x.lineTo(M, M / 2); x.stroke(); x.setLineDash([]);
    const lbl = (t, px, py, size, col) => { x.font = `900 ${size}px ui-rounded, Nunito, system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = size * 0.3; x.strokeStyle = '#4a3d5e'; x.strokeText(t, px, py); x.fillStyle = col || '#fff'; x.fillText(t, px, py); };
    const fs = M / 50;
    lbl('Daisy Coast', M * 0.25, M * 0.035, fs * 0.9); lbl('Peach Canyons', M * 0.75, M * 0.035, fs * 0.9); lbl('Mint Riverlands', M * 0.25, M * 0.965, fs * 0.9); lbl('Pink Delta', M * 0.75, M * 0.965, fs * 0.9);
    for (const p of DATA.pads) { x.beginPath(); x.arc(p.x * k, p.z * k, Math.max(3, p.r * k), 0, 7); x.fillStyle = '#ffd9b5'; x.fill(); x.lineWidth = 2; x.strokeStyle = '#4a3d5e'; x.stroke(); }
    for (const l of DATA.landmarks) { const d = save.discoveries.includes(l.id); lbl(d ? '★' : '?', l.x * k, l.z * k, fs * 1.1, d ? '#ffd45e' : 'rgba(255,255,255,.75)'); if (d) lbl(l.name, l.x * k, l.z * k + fs * 1.1, fs * 0.62); }
    if (G.rings) G.rings.forEach((r, i) => { if (i < G.ringIdx) return; x.beginPath(); x.arc(r.x * k, r.z * k, fs * 0.45, 0, 7); x.fillStyle = i === G.ringIdx ? '#ffd45e' : '#fff'; x.fill(); x.lineWidth = 2; x.strokeStyle = '#4a3d5e'; x.stroke(); });
    const tg = G.s && currentTarget(); if (tg) lbl('◆', tg.x * k, tg.z * k, fs * 1.4, tg.kind === 'pad' ? '#9ff0c6' : '#ffd45e');
    if (G.waypoint) { lbl('◆', G.waypoint.x * k, G.waypoint.z * k, fs * 1.3, '#c6b5ff'); }
    if (G.s) { const s = G.s; x.save(); x.translate(s.x * k, s.z * k); x.rotate(s.heading); x.beginPath(); x.moveTo(0, -fs); x.lineTo(fs * 0.7, fs * 0.7); x.lineTo(0, fs * 0.3); x.lineTo(-fs * 0.7, fs * 0.7); x.closePath(); x.fillStyle = '#ff9ad5'; x.fill(); x.lineWidth = 3; x.strokeStyle = '#4a3d5e'; x.stroke(); x.restore(); }
  }
  function openMap() { AU.sfx('open'); if (G.screen === 'play') { G.paused = true; mapReturn = 'play'; } else mapReturn = G.screen; showScreen('map'); }

  // ------------------------------------------------------------------ actions
  function cycleCamera() {
    if (!G.s) return; const cyc = ['cockpit', 'chase', 'overhead']; G.camMode = cyc[(cyc.indexOf(G.camMode) + 1) % 3]; G.camState = null; G.camSwitched = true; save.view = G.camMode; persist(); AU.sfx('click');
    toast({ cockpit: 'Cockpit view', chase: 'Chase view', overhead: 'Overhead view' }[G.camMode]);
  }
  function toggleView() {
    if (!G.s) return; G.camMode = G.camMode === 'overhead' ? 'cockpit' : 'overhead'; G.camState = null; G.camSwitched = true; save.view = G.camMode; persist(); AU.sfx('click');
  }
  function toggleMute() { save.settings.muted = !save.settings.muted; persist(); AU.start(); AU.apply(); }

  function wireUI() {
    const on = (id, fn) => $(id).addEventListener('click', (e) => { AU.start(); fn(e); });
    on('tPlay', () => { AU.sfx('click'); showScreen('ships'); });
    on('tSettings', () => { settingsReturn = 'title'; showScreen('settings'); });
    on('shBack', () => { AU.sfx('back'); showScreen('title'); }); on('shGo', () => { AU.sfx('click'); showScreen('modes'); });
    on('moBack', () => showScreen('ships')); on('msBack', () => showScreen('modes'));
    on('pResume', resume); on('pRestart', () => restartMission()); on('pMap', () => { mapReturn = 'pause'; showScreen('map'); });
    on('pSettings', () => { settingsReturn = 'pause'; showScreen('settings'); }); on('pMenu', toMenu);
    on('sBack', () => showScreen(settingsReturn));
    on('sReset', () => $('confirm').classList.remove('hidden'));
    on('cNo', () => $('confirm').classList.add('hidden'));
    on('cYes', () => { const st = save.settings; save = defaultSave(); save.settings = st; persist(); $('confirm').classList.add('hidden'); toast('Progress reset'); buildSettings(); });
    on('rRetry', () => restartMission()); on('rNext', () => { const n = nextMission(); if (n) startMission(n); });
    on('rFree', () => startMission({ kind: 'free' })); on('rMenu', toMenu);
    on('mapClose', () => { AU.sfx('close'); showScreen(mapReturn); }); on('mapX', () => { AU.sfx('close'); showScreen(mapReturn); }); on('mapClear', () => { G.waypoint = null; drawMap(); });
    on('hbPause', pause); on('hbMap', openMap); on('hbCam', cycleCamera); on('hbMute', toggleMute);
    on('skipTut', () => { save.tutorialDone = true; persist(); G.running = false; G.finished = true; toast('Tutorial skipped'); showScreen('modes'); });
    $('mapCanvas').addEventListener('pointerdown', (e) => {
      const r = e.currentTarget.getBoundingClientRect(); const wx = (e.clientX - r.left) / r.width * W0, wz = (e.clientY - r.top) / r.height * W0;
      if (G.waypoint && Math.hypot(G.waypoint.x - wx, G.waypoint.z - wz) < 450) G.waypoint = null; else G.waypoint = { x: wx, z: wz };
      AU.sfx('click'); drawMap();
    });
    // touch buttons
    const tap = (id, fn) => $(id).addEventListener('pointerdown', (e) => { e.preventDefault(); AU.start(); fn(); });
    tap('tbCam', cycleCamera); tap('tbRoll', barrelRoll); tap('tbMap', openMap); tap('tbLand', tryLand); tap('tbPause', pause);
    const fb = $('tbFire');
    fb.addEventListener('pointerdown', (e) => { e.preventDefault(); try { fb.setPointerCapture(e.pointerId); } catch (_) {} touch.fire = true; fb.classList.add('on'); AU.start(); try { navigator.vibrate && navigator.vibrate(15); } catch (_) {} });
    fb.addEventListener('touchstart', (e) => { e.preventDefault(); touch.fire = true; fb.classList.add('on'); AU.start(); }, { passive: false });
    fb.addEventListener('touchend', () => { touch.fire = false; fb.classList.remove('on'); });
    const fUp = () => { touch.fire = false; fb.classList.remove('on'); }; fb.addEventListener('pointerup', fUp); fb.addEventListener('pointercancel', fUp); fb.addEventListener('lostpointercapture', fUp);
    const bb = $('tbBoost');
    bb.addEventListener('pointerdown', (e) => { e.preventDefault(); bb.setPointerCapture(e.pointerId); touch.boost = true; bb.classList.add('on'); AU.start(); });
    const bUp = () => { touch.boost = false; bb.classList.remove('on'); }; bb.addEventListener('pointerup', bUp); bb.addEventListener('pointercancel', bUp); bb.addEventListener('lostpointercapture', bUp);
    // stick
    const zone = $('stickZone'), base = $('stickBase'), knob = $('stickKnob');
    zone.addEventListener('pointerdown', (e) => {
      if (touch.stickId !== null) return; e.preventDefault(); zone.setPointerCapture(e.pointerId); touch.stickId = e.pointerId;
      const zr = zone.getBoundingClientRect(); touch.ox = e.clientX; touch.oy = e.clientY; base.style.left = (e.clientX - zr.left) + 'px'; base.style.top = (e.clientY - zr.top) + 'px'; touch.sx = touch.sy = 0;
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== touch.stickId) return; const R = 56; let dx = e.clientX - touch.ox, dy = e.clientY - touch.oy; const l = Math.hypot(dx, dy); if (l > R) { dx *= R / l; dy *= R / l; }
      touch.sx = dx / R; touch.sy = dy / R; knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    });
    const sUp = (e) => { if (e.pointerId !== touch.stickId) return; touch.stickId = null; touch.sx = touch.sy = 0; knob.style.transform = 'translate(-50%,-50%)'; };
    zone.addEventListener('pointerup', sUp); zone.addEventListener('pointercancel', sUp);
    // throttle slider
    const th = $('throttle');
    const thSet = (e) => { const r = th.getBoundingClientRect(); const f = clamp(1 - (e.clientY - r.top - 6) / (r.height - 12), 0, 1); touch.thrSet = C.MIN + f * (C.MAX - C.MIN); };
    th.addEventListener('pointerdown', (e) => { e.preventDefault(); th.setPointerCapture(e.pointerId); touch.thrId = e.pointerId; thSet(e); });
    th.addEventListener('pointermove', (e) => { if (e.pointerId === touch.thrId) thSet(e); });
    const tUp = (e) => { if (e.pointerId === touch.thrId) { touch.thrId = null; touch.thrSet = null; } }; th.addEventListener('pointerup', tUp); th.addEventListener('pointercancel', tUp);
    window.addEventListener('touchstart', () => { if (!isTouch) { isTouch = true; cockpitCache = null; } }, { passive: true });
    // keyboard
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      if (G.screen === 'play') {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
        if (!e.repeat) {
          if (e.code === 'Escape' || e.code === 'KeyP') { pause(); return; }
          if (e.code === 'KeyC') cycleCamera(); if (e.code === 'KeyM') openMap(); if (e.code === 'KeyE') tryLand();
          if (e.code === 'Space') toggleView(); if (e.code === 'KeyQ') barrelRoll();
        }
        keys.add(e.code); AU.start();
      } else if (e.code === 'Escape') {
        if (G.screen === 'pause') resume(); else if (G.screen === 'map') showScreen(mapReturn); else if (G.screen === 'settings') showScreen(settingsReturn);
      } else if (e.code === 'KeyM' && G.screen === 'map') showScreen(mapReturn);
    });
    window.addEventListener('keyup', (e) => keys.delete(e.code));
    // only a real mouse steers: taps on a phone also send mouse events, which used to leave the ship turning toward the last tap
    window.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; mouse.x = e.clientX; mouse.y = e.clientY; mouse.moved = true; });
    window.addEventListener('touchstart', () => { mouse.moved = false; mouse.thrust = false; }, { passive: true });
    // a pointer that has left the window (or a hidden tab) must not keep steering the ship
    const mouseGone = () => { mouse.moved = false; mouse.thrust = false; mouse.fire = false; };
    document.addEventListener('mouseleave', mouseGone); window.addEventListener('blur', mouseGone);
    document.addEventListener('mouseout', (e) => { if (!e.relatedTarget) mouseGone(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { mouseGone(); keys.clear && keys.clear(); } });
    // click to roll, hold to fire the thrusters
    ov.addEventListener('contextmenu', (e) => { if (G.screen === 'play') e.preventDefault(); });
    ov.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button === 2 && G.screen === 'play') { e.preventDefault(); AU.start(); mouse.fire = true; } });
    window.addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse' && e.button === 2) mouse.fire = false; });
    ov.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || G.screen !== 'play') return;
      AU.start(); mouse.downT = performance.now(); clearTimeout(mouse.timer); mouse.timer = setTimeout(() => { mouse.thrust = true; }, 190);
    });
    const mUp = (e) => { if (e.pointerType !== 'mouse') return; clearTimeout(mouse.timer); if (!mouse.thrust && performance.now() - mouse.downT < 240 && G.screen === 'play') barrelRoll(); mouse.thrust = false; mouse.downT = 1e12; };
    window.addEventListener('pointerup', mUp); window.addEventListener('pointercancel', mUp);
    ov.addEventListener('wheel', (e) => { if (G.screen !== 'play') return; e.preventDefault(); mouse.wheel = e.deltaY < 0 ? 1 : -1; mouse.wheelT = 0.35; }, { passive: false });
    window.addEventListener('blur', () => { keys.clear(); pause(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { keys.clear(); pause(); } });
    window.addEventListener('resize', resize);
    window.addEventListener('pointerdown', () => AU.start(), { once: false, passive: true });
  }

  // ------------------------------------------------------------------ main loop
  let lastT = performance.now(), acc = 0, clock = 0;
  function frame(now) {
    const dt = Math.min(0.1, Math.max(0, (now - lastT) / 1000)); lastT = now; clock += dt;
    let alpha = 1;
    if (G.screen === 'play' && !G.paused && G.s) {
      acc += dt; let n = 0;
      while (acc >= C.DT && n < 24) { G.prev = S.copyState(G.s); tick(C.DT); acc -= C.DT; n++; }
      if (n >= 24) acc = 0;
      alpha = acc / C.DT;
      updateHUD();
    }
    if (AU.ctx) {
      const live = G.screen === 'play' && !G.paused && G.s && G.s.mode !== 'landed' && !G.crash;
      AU.engine(!!live, G.s ? (G.s.throttle - C.MIN) / (C.MAX - C.MIN) : 0, G.s ? G.s.speed : 0, G.s && G.s.boosting); AU.tickMusic();
    }
    if (art) render(alpha, dt, clock);
    requestAnimationFrame(frame);
  }

  // ------------------------------------------------------------------ boot
  async function boot() {
    loadSave(); document.body.classList.toggle('rm', save.settings.reducedMotion);
    document.querySelectorAll('h1:not(.sr), h2').forEach((h) => brandText(h, h.textContent));
    resize();
    if (!initGL()) { $('loadMsg').textContent = 'This browser cannot run WebGL, which the game needs for the planet surface.'; return; }
    art = ART.build();
    buildWorld(); loadShip3D(save.ship);
    wireUI();
    requestAnimationFrame(frame);
    const missing = await loadAll();
    if (missing.length) await showFix(missing);
    $('loadMsg').textContent = 'Ready!';
    showScreen('title');
    window.PPF_DEBUG = { tryLand, currentTarget, proj: (x, y, z) => Object.assign({}, proj(x, y, z)), G, cam, save: () => save, start: startMission, show: showScreen, cycleCamera, tryLand, keys, DATA };
  }
  boot();
})();
