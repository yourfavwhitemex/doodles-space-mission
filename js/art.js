// Pastel Planet Flyers — illustrated sprite art (scenery, markers, ship view derivatives, cockpit)
(function () {
  'use strict';
  const INK = '#4a3d5e';
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; };
  // deterministic jitter so the "hand-drawn" wobble is stable
  let seed = 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  function blobPath(ctx, cx, cy, r, wob, n) {
    n = n || 18; ctx.beginPath();
    const pts = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const rr = r * (1 + (rnd() - 0.5) * wob); pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n];
      const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
      if (i === 0) ctx.moveTo((pts[n - 1][0] + p[0]) / 2, (pts[n - 1][1] + p[1]) / 2);
      ctx.quadraticCurveTo(p[0], p[1], mx, my);
    }
    ctx.closePath();
  }

  // ---------- trees ----------
  function tree(v) {
    seed = 100 + v * 37;
    const c = mk(256, 256), x = c.getContext('2d'); x.lineJoin = 'round'; x.lineCap = 'round';
    // trunk
    x.fillStyle = '#b07a6c'; x.strokeStyle = INK; x.lineWidth = 5;
    x.beginPath(); x.moveTo(116, 252); x.quadraticCurveTo(120, 190, 112, 150); x.lineTo(144, 150); x.quadraticCurveTo(136, 190, 140, 252); x.closePath(); x.fill(); x.stroke();
    const puffs = [];
    const n = 4 + (v % 2);
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + v; puffs.push([128 + Math.cos(a) * 46, 104 + Math.sin(a) * 30, 40 + rnd() * 10]); }
    puffs.push([128, 92, 50]); puffs.push([128 + (rnd() - .5) * 30, 60, 36]);
    x.lineWidth = 11; x.strokeStyle = INK;
    for (const p of puffs) { blobPath(x, p[0], p[1], p[2], 0.12, 14); x.stroke(); }
    x.fillStyle = '#f59bd0';
    for (const p of puffs) { blobPath(x, p[0], p[1], p[2], 0.12, 14); x.fill(); }
    // cel shade
    x.save(); x.beginPath(); for (const p of puffs) { x.moveTo(p[0] + p[2], p[1]); x.arc(p[0], p[1], p[2], 0, Math.PI * 2); } x.clip();
    x.fillStyle = '#e07bbd';
    for (const p of puffs) { x.beginPath(); x.ellipse(p[0] + p[2] * 0.35, p[1] + p[2] * 0.45, p[2] * 0.85, p[2] * 0.55, 0, 0, Math.PI * 2); x.fill(); }
    x.fillStyle = '#ffc9e8';
    for (const p of puffs) { x.beginPath(); x.ellipse(p[0] - p[2] * 0.35, p[1] - p[2] * 0.4, p[2] * 0.32, p[2] * 0.2, -0.5, 0, Math.PI * 2); x.fill(); }
    x.restore();
    // soft inner lines
    x.strokeStyle = 'rgba(74,61,94,.35)'; x.lineWidth = 3;
    for (let i = 0; i < 3; i++) { const p = puffs[i]; x.beginPath(); x.arc(p[0], p[1], p[2] * 0.7, 0.3, 1.3); x.stroke(); }
    return c;
  }

  // ---------- mountains (lavender) ----------
  function mountain(v) {
    seed = 300 + v * 53;
    const W = 512, H = 400, c = mk(W, H), x = c.getContext('2d'); x.lineJoin = 'round'; x.lineCap = 'round';
    const peakX = 230 + v * 30, peakY = 30 + v * 12;
    const L = [[10, 392], [70, 300], [120, 220], [peakX - 40, peakY + 40], [peakX, peakY]];
    const R = [[peakX + 50, peakY + 50], [380, 170], [430, 260], [500, 392]];
    const path = () => {
      x.beginPath(); x.moveTo(10, 395);
      x.bezierCurveTo(60, 330, 90, 250, 140, 205); x.bezierCurveTo(180, 160, peakX - 40, peakY + 10, peakX, peakY);
      x.bezierCurveTo(peakX + 40, peakY - 8, peakX + 60, peakY + 50, 360, 150); x.bezierCurveTo(400, 190, 450, 300, 502, 395); x.closePath();
    };
    path(); x.fillStyle = '#c7b5ef'; x.fill();
    x.save(); path(); x.clip();
    // shadow side
    x.fillStyle = '#a995df'; x.beginPath(); x.moveTo(peakX, peakY); x.bezierCurveTo(peakX + 10, 150, peakX + 50, 260, peakX + 30, 400); x.lineTo(520, 400); x.lineTo(520, 0); x.closePath(); x.fill();
    // lit ridge
    x.fillStyle = '#ddd1f8'; x.beginPath(); x.moveTo(peakX, peakY); x.bezierCurveTo(peakX - 30, 120, peakX - 90, 160, 120, 240); x.bezierCurveTo(170, 200, peakX - 30, 150, peakX - 6, 120); x.closePath(); x.fill();
    // cap
    x.fillStyle = '#f5f1fd'; x.beginPath(); x.moveTo(peakX - 34, peakY + 46); x.quadraticCurveTo(peakX - 10, peakY - 6, peakX + 6, peakY - 2); x.quadraticCurveTo(peakX + 40, peakY + 10, peakX + 52, peakY + 56);
    x.quadraticCurveTo(peakX + 30, peakY + 44, peakX + 12, peakY + 64); x.quadraticCurveTo(peakX - 8, peakY + 44, peakX - 34, peakY + 46); x.fill();
    x.strokeStyle = 'rgba(74,61,94,.35)'; x.lineWidth = 3;
    for (let i = 0; i < 4; i++) { const y = 150 + i * 55; x.beginPath(); x.moveTo(60 + i * 25 + rnd() * 20, y + 40); x.quadraticCurveTo(200 + rnd() * 60, y - 10, 300 + i * 15, y + 50); x.stroke(); }
    // grassy foot
    x.fillStyle = '#9fde8a'; x.beginPath(); x.moveTo(0, 400); for (let i = 0; i <= 10; i++) x.quadraticCurveTo(i * 52 - 26, 372 - rnd() * 14, i * 52, 386); x.lineTo(520, 400); x.fill();
    x.restore();
    path(); x.strokeStyle = INK; x.lineWidth = 6; x.stroke();
    return c;
  }

  // ---------- mesas (peach plateaus with pink striped cliffs) ----------
  function mesa(v) {
    seed = 500 + v * 71;
    const W = 512, H = 320, c = mk(W, H), x = c.getContext('2d'); x.lineJoin = 'round';
    const top = 70 + v * 6;
    const body = () => { x.beginPath(); x.moveTo(30, 310); x.bezierCurveTo(26, 230, 46, 140, 60, top + 10); x.lineTo(452, top + 10); x.bezierCurveTo(466, 140, 486, 230, 482, 310); x.closePath(); };
    body(); x.fillStyle = '#f3a3b4'; x.fill();
    x.save(); body(); x.clip();
    x.strokeStyle = '#df869d'; x.lineWidth = 7;
    for (let i = 0; i < 6; i++) { const y = top + 45 + i * 38; x.beginPath(); x.moveTo(0, y); for (let k = 0; k <= 8; k++) x.lineTo(k * 64, y + Math.sin(k * 1.7 + i + v) * 6); x.stroke(); }
    x.fillStyle = 'rgba(160,80,120,.18)'; x.fillRect(330, 0, 200, 400);
    x.restore(); body(); x.strokeStyle = INK; x.lineWidth = 6; x.stroke();
    // top
    x.beginPath(); x.ellipse(256, top + 10, 200, 46, 0, 0, Math.PI * 2); x.fillStyle = '#fbd5ad'; x.fill(); x.stroke();
    x.fillStyle = '#ffe4c6'; x.beginPath(); x.ellipse(220, top + 2, 110, 20, 0, 0, Math.PI * 2); x.fill();
    // little rocks on top
    x.fillStyle = '#c7b5ef'; x.lineWidth = 4;
    for (let i = 0; i < 3; i++) { const px = 170 + i * 70 + rnd() * 20, py = top + 4 + rnd() * 16; x.beginPath(); x.ellipse(px, py, 14, 9, 0, 0, Math.PI * 2); x.fill(); x.stroke(); }
    return c;
  }

  function rock(v) {
    seed = 700 + v * 13;
    const c = mk(160, 110), x = c.getContext('2d'); x.lineJoin = 'round';
    const bs = [[60, 72, 42], [104, 82, 30], [34, 88, 22]];
    x.strokeStyle = INK; x.lineWidth = 9;
    const shape = (b) => { x.beginPath(); x.moveTo(b[0] - b[2], 106); x.bezierCurveTo(b[0] - b[2], b[1] - b[2] * 1.2, b[0] + b[2], b[1] - b[2] * 1.2, b[0] + b[2], 106); x.closePath(); };
    for (const b of bs) { shape(b); x.stroke(); }
    for (const b of bs) { shape(b); x.fillStyle = '#c3b3ec'; x.fill(); }
    x.save(); x.beginPath(); for (const b of bs) { x.moveTo(b[0] - b[2], 106); x.bezierCurveTo(b[0] - b[2], b[1] - b[2] * 1.2, b[0] + b[2], b[1] - b[2] * 1.2, b[0] + b[2], 106); } x.clip();
    x.fillStyle = '#a693db'; for (const b of bs) { x.beginPath(); x.ellipse(b[0] + b[2] * .6, b[1] + b[2] * .4, b[2] * .7, b[2], 0, 0, 7); x.fill(); }
    x.fillStyle = '#e4dafb'; for (const b of bs) { x.beginPath(); x.ellipse(b[0] - b[2] * .35, b[1] - b[2] * .25, b[2] * .3, b[2] * .18, -.5, 0, 7); x.fill(); }
    x.restore();
    return c;
  }

  function flower(v) {
    seed = 900 + v * 7;
    const c = mk(128, 80), x = c.getContext('2d');
    x.fillStyle = '#7fcf7a'; x.strokeStyle = INK; x.lineWidth = 2.5;
    for (let i = 0; i < 4; i++) { x.beginPath(); x.ellipse(20 + i * 30, 70, 12, 6, (i % 2 ? .5 : -.5), 0, 7); x.fill(); x.stroke(); }
    const n = 3 + (v % 2);
    for (let i = 0; i < n; i++) {
      const fx = 22 + i * (84 / (n - 1)) + (rnd() - .5) * 8, fy = 34 + rnd() * 22, r = 12 + rnd() * 4;
      const yellow = (i + v) % 4 === 0;
      for (let p = 0; p < 5; p++) { const a = p / 5 * Math.PI * 2; x.beginPath(); x.ellipse(fx + Math.cos(a) * r * .62, fy + Math.sin(a) * r * .62, r * .5, r * .36, a, 0, 7); x.fillStyle = yellow ? '#fff1a3' : '#ffffff'; x.fill(); x.stroke(); }
      x.beginPath(); x.arc(fx, fy, r * .36, 0, 7); x.fillStyle = '#ffd34d'; x.fill(); x.stroke();
    }
    return c;
  }

  function cloud(v) {
    seed = 1100 + v * 19;
    const c = mk(512, 240), x = c.getContext('2d');
    const puffs = [];
    for (let i = 0; i < 6; i++) puffs.push([90 + i * 66 + rnd() * 20, 150 - Math.sin(i / 5 * Math.PI) * 50 - rnd() * 20, 50 + Math.sin(i / 5 * Math.PI) * 40 + rnd() * 10]);
    const all = () => { x.beginPath(); for (const p of puffs) { x.moveTo(p[0] + p[2], p[1]); x.arc(p[0], p[1], p[2], 0, Math.PI * 2); } x.rect(70, 150, 380, 50); };
    x.save(); x.shadowColor = 'rgba(150,130,200,.0)'; all(); x.fillStyle = '#ffffff'; x.fill(); x.restore();
    x.save(); all(); x.clip();
    x.fillStyle = '#e2d9f6'; x.beginPath(); x.ellipse(256, 215, 260, 45, 0, 0, 7); x.fill();
    x.fillStyle = '#f2ecfc'; x.beginPath(); x.ellipse(256, 178, 250, 18, 0, 0, 7); x.fill();
    x.restore();
    x.strokeStyle = 'rgba(160,145,205,.85)'; x.lineWidth = 4;
    // outline: draw only outer edge using stroke behind fill trick
    const o = mk(512, 240), ox = o.getContext('2d');
    ox.lineWidth = 8; ox.strokeStyle = 'rgba(150,135,200,.9)';
    ox.beginPath(); for (const p of puffs) { ox.moveTo(p[0] + p[2], p[1]); ox.arc(p[0], p[1], p[2], 0, Math.PI * 2); } ox.rect(70, 150, 380, 50); ox.stroke();
    ox.globalCompositeOperation = 'destination-out'; ox.beginPath(); for (const p of puffs) { ox.moveTo(p[0] + p[2], p[1]); ox.arc(p[0], p[1], p[2], 0, Math.PI * 2); } ox.rect(70, 150, 380, 50); ox.fill();
    x.drawImage(o, 0, 0);
    return c;
  }

  function tower() {
    const c = mk(256, 384), x = c.getContext('2d'); x.lineJoin = 'round'; x.strokeStyle = INK; x.lineWidth = 6;
    x.fillStyle = '#f6f1fb'; x.beginPath(); x.moveTo(60, 380); x.lineTo(80, 200); x.lineTo(176, 200); x.lineTo(196, 380); x.closePath(); x.fill(); x.stroke();
    x.fillStyle = '#e0d6f5'; x.beginPath(); x.moveTo(150, 200); x.lineTo(176, 200); x.lineTo(196, 380); x.lineTo(160, 380); x.closePath(); x.fill();
    x.fillStyle = '#9fe3f6'; x.fillRect(84, 250, 88, 20); x.strokeRect(84, 250, 88, 20);
    x.fillStyle = '#c4b4f2'; x.beginPath(); x.ellipse(128, 200, 70, 24, 0, 0, 7); x.fill(); x.stroke();
    x.beginPath(); x.arc(128, 190, 56, Math.PI, 0); x.fillStyle = '#cbbdf6'; x.fill(); x.stroke();
    x.fillStyle = 'rgba(255,255,255,.7)'; x.beginPath(); x.ellipse(105, 165, 16, 8, -.6, 0, 7); x.fill();
    x.beginPath(); x.moveTo(128, 134); x.lineTo(128, 60); x.stroke();
    x.fillStyle = '#ff9ad2'; x.beginPath(); x.arc(128, 52, 14, 0, 7); x.fill(); x.stroke();
    x.fillStyle = '#fff3a8'; for (let i = 0; i < 3; i++) { x.beginPath(); x.arc(100 + i * 28, 320, 9, 0, 7); x.fill(); x.stroke(); }
    return c;
  }
  function station() {
    const c = mk(256, 256), x = c.getContext('2d'); x.lineJoin = 'round'; x.strokeStyle = INK; x.lineWidth = 6;
    x.fillStyle = '#fdf0f5'; x.beginPath(); x.roundRect(40, 140, 176, 110, 26); x.fill(); x.stroke();
    x.fillStyle = '#f2d9e6'; x.fillRect(150, 146, 60, 100);
    x.fillStyle = '#c4b4f2'; x.beginPath(); x.arc(128, 142, 70, Math.PI, 0); x.closePath(); x.fill(); x.stroke();
    x.fillStyle = '#9fe3f6'; x.beginPath(); x.arc(92, 196, 18, 0, 7); x.fill(); x.stroke(); x.beginPath(); x.arc(164, 196, 18, 0, 7); x.fill(); x.stroke();
    x.beginPath(); x.moveTo(128, 72); x.lineTo(128, 24); x.stroke();
    x.fillStyle = '#ffe58f'; x.beginPath(); x.moveTo(128, 24); x.lineTo(176, 36); x.lineTo(128, 50); x.closePath(); x.fill(); x.stroke();
    return c;
  }
  function orb() {
    const c = mk(128, 128), x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 10, 64, 64, 62); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(.5, 'rgba(180,250,230,.45)'); g.addColorStop(1, 'rgba(180,250,230,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const g2 = x.createRadialGradient(54, 52, 4, 64, 64, 30); g2.addColorStop(0, '#ffffff'); g2.addColorStop(.45, '#bff7e2'); g2.addColorStop(1, '#8fd8f5');
    x.beginPath(); x.arc(64, 64, 30, 0, 7); x.fillStyle = g2; x.fill(); x.lineWidth = 4; x.strokeStyle = INK; x.stroke();
    x.fillStyle = '#ffb3dc'; x.beginPath(); x.arc(76, 76, 9, 0, 7); x.fill();
    x.fillStyle = '#fff'; x.beginPath(); x.ellipse(54, 50, 9, 5, -.6, 0, 7); x.fill();
    return c;
  }

  // ---------- ship derivatives ----------
  // Rear chase-view and banking sprites are derived from the uploaded top-down artwork: foreshortened,
  // given hull depth from the design's own silhouette and shaded for the banked wing.
  function shipViews(img, pal) {
    const iw = img.width, ih = img.height;
    const sil = mk(iw, ih), sx = sil.getContext('2d');
    sx.drawImage(img, 0, 0); sx.globalCompositeOperation = 'source-in'; sx.fillStyle = pal.dark; sx.fillRect(0, 0, iw, ih);
    const fy = 0.5, depth = Math.round(ih * 0.07);
    const rear = mk(iw, ih * fy + depth + 8), rx = rear.getContext('2d');
    rx.globalAlpha = 0.85; rx.drawImage(sil, 0, depth, iw, ih * fy); rx.globalAlpha = 1;
    rx.drawImage(img, 0, 0, iw, ih * fy);
    // soft cel shade on the lower half for volume
    rx.globalCompositeOperation = 'source-atop';
    const g = rx.createLinearGradient(0, 0, 0, rear.height); g.addColorStop(0, 'rgba(255,255,255,.10)'); g.addColorStop(.55, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(60,40,90,.16)');
    rx.fillStyle = g; rx.fillRect(0, 0, iw, rear.height);
    const bank = (dir) => {
      const c = mk(iw, rear.height * 1.25), x = c.getContext('2d');
      x.translate(iw / 2, c.height / 2); x.transform(0.9, dir * 0.16, 0, 1, 0, 0); x.drawImage(rear, -iw / 2, -rear.height / 2);
      x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-atop';
      const gg = x.createLinearGradient(0, 0, iw, 0);
      if (dir > 0) { gg.addColorStop(0, 'rgba(255,255,255,.12)'); gg.addColorStop(1, 'rgba(60,40,90,.24)'); } else { gg.addColorStop(0, 'rgba(60,40,90,.24)'); gg.addColorStop(1, 'rgba(255,255,255,.12)'); }
      x.fillStyle = gg; x.fillRect(0, 0, iw, c.height);
      return c;
    };
    return { top: img, rear, left: bank(-1), right: bank(1), w: iw, h: ih };
  }
  // placeholder (clearly labelled) if a ship image is missing
  function placeholderShip(pal, label) {
    const c = mk(400, 400), x = c.getContext('2d');
    x.lineWidth = 8; x.strokeStyle = INK; x.fillStyle = pal.body;
    x.beginPath(); x.ellipse(200, 200, 110, 170, 0, 0, 7); x.fill(); x.stroke();
    x.fillStyle = pal.glass; x.beginPath(); x.arc(200, 170, 60, 0, 7); x.fill(); x.stroke();
    x.fillStyle = INK; x.font = 'bold 34px sans-serif'; x.textAlign = 'center'; x.fillText('TEMP', 200, 330); x.font = '22px sans-serif'; x.fillText(label, 200, 362);
    return c;
  }

  // ---------- cockpit ----------
  function cockpit(W, H, ship, touch) {
    const pal = ship.pal, c = mk(W, H), x = c.getContext('2d');
    x.lineJoin = 'round'; x.lineCap = 'round';
    const u = Math.min(W, H * 1.8) / 1000; // unit
    const top = H * (touch ? 0.775 : 0.745);
    const hump = top - 34 * u;
    // canopy frame (thin, keeps upper two-thirds open)
    x.strokeStyle = INK; x.lineWidth = 16 * u;
    const frame = () => { x.beginPath(); x.moveTo(-10, H * 0.42); x.bezierCurveTo(W * 0.02, H * 0.12, W * 0.08, -H * 0.02, W * 0.2, -H * 0.04);
      x.moveTo(W + 10, H * 0.42); x.bezierCurveTo(W * 0.98, H * 0.12, W * 0.92, -H * 0.02, W * 0.8, -H * 0.04); };
    frame(); x.stroke(); x.strokeStyle = pal.trim; x.lineWidth = 9 * u; frame(); x.stroke();
    // reflections
    x.strokeStyle = 'rgba(255,255,255,.16)'; x.lineWidth = 10 * u;
    x.beginPath(); x.arc(W * 0.2, H * 0.55, H * 0.42, Math.PI * 1.12, Math.PI * 1.32); x.stroke();
    x.lineWidth = 5 * u; x.beginPath(); x.arc(W * 0.2, H * 0.55, H * 0.36, Math.PI * 1.15, Math.PI * 1.25); x.stroke();
    // struts down to dash
    x.strokeStyle = INK; x.lineWidth = 14 * u;
    x.beginPath(); x.moveTo(W * 0.035, H * 0.45); x.lineTo(W * 0.07, top + 4); x.moveTo(W * 0.965, H * 0.45); x.lineTo(W * 0.93, top + 4); x.stroke();
    x.strokeStyle = pal.trim; x.lineWidth = 7 * u; x.stroke();
    // dashboard body
    const dash = () => { x.beginPath(); x.moveTo(-10, H + 10); x.lineTo(-10, top + 20 * u); x.quadraticCurveTo(W * 0.1, top, W * 0.28, top);
      x.quadraticCurveTo(W * 0.36, top, W * 0.38, hump); x.lineTo(W * 0.62, hump); x.quadraticCurveTo(W * 0.64, top, W * 0.72, top);
      x.quadraticCurveTo(W * 0.9, top, W + 10, top + 20 * u); x.lineTo(W + 10, H + 10); x.closePath(); };
    dash(); x.fillStyle = pal.body; x.fill();
    x.save(); dash(); x.clip();
    x.fillStyle = 'rgba(70,50,100,.13)'; x.fillRect(0, top + (H - top) * 0.55, W, H);
    x.strokeStyle = 'rgba(255,255,255,.45)'; x.lineWidth = 10 * u; x.translate(0, 9 * u); dash(); x.stroke(); x.setTransform(1, 0, 0, 1, 0, 0);
    x.restore();
    dash(); x.strokeStyle = INK; x.lineWidth = 7 * u; x.stroke();
    // trim band
    x.strokeStyle = pal.trim; x.lineWidth = 6 * u; x.beginPath(); x.moveTo(0, top + 30 * u); x.quadraticCurveTo(W * 0.5, top + 14 * u, W, top + 30 * u); x.stroke();
    // ship-specific details
    const decoY = top + (H - top) * 0.78;
    if (ship.id === 'flower_cruiser') daisy(x, W * 0.5, decoY, 22 * u);
    if (ship.id === 'lavender_saucer') { for (const f of [0.06, 0.12, 0.88, 0.94]) { x.beginPath(); x.arc(W * f, top + (H - top) * 0.55, 14 * u, 0, 7); x.fillStyle = '#74aef2'; x.fill(); x.lineWidth = 4 * u; x.strokeStyle = INK; x.stroke(); } }
    if (ship.id === 'pink_flyer') { for (const f of [0.08, 0.92]) { x.beginPath(); x.ellipse(W * f, top + 40 * u, 22 * u, 15 * u, 0, 0, 7); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 4 * u; x.strokeStyle = INK; x.stroke(); } }
    if (ship.id === 'cyan_glider') { for (const f of [0.05, 0.95]) { x.beginPath(); x.roundRect(W * f - 26 * u, top + 30 * u, 52 * u, (H - top), 22 * u); x.fillStyle = '#fbe3ee'; x.fill(); x.lineWidth = 5 * u; x.strokeStyle = INK; x.stroke(); } }
    if (ship.id === 'white_explorer') { x.fillStyle = pal.trim; x.beginPath(); x.roundRect(-10, H - 26 * u, W + 20, 40 * u, 10 * u); x.fill(); x.lineWidth = 5 * u; x.strokeStyle = INK; x.stroke(); }
    // instrument layout
    const span = touch ? [0.3, 0.7] : [0.14, 0.86];
    const L = (f) => W * (span[0] + (span[1] - span[0]) * f);
    const gy = top + (H - top) * 0.47;
    const r = Math.min((H - top) * 0.36, W * (span[1] - span[0]) * 0.085);
    const g = { speed: [L(0.04), gy, r], alt: [L(0.22), gy, r], horizon: [L(0.5), gy - r * 0.08, r * 1.18], heading: [L(0.78), gy, r], nav: [L(0.96), gy, r],
      boost: [W * 0.5, hump - 4 * u + (top - hump) * 0.5, W * 0.1, 12 * u], u };
    for (const k of ['speed', 'alt', 'horizon', 'heading']) { const [cx, cy, rr] = g[k]; x.beginPath(); x.arc(cx, cy, rr + 7 * u, 0, 7); x.fillStyle = pal.trim; x.fill(); x.lineWidth = 5 * u; x.strokeStyle = INK; x.stroke();
      x.beginPath(); x.arc(cx, cy, rr, 0, 7); x.fillStyle = '#fbf8ff'; x.fill(); x.stroke(); }
    { const [cx, cy, rr] = g.nav; x.beginPath(); x.roundRect(cx - rr - 7 * u, cy - rr - 7 * u, (rr + 7 * u) * 2, (rr + 7 * u) * 2, 16 * u); x.fillStyle = pal.trim; x.fill(); x.lineWidth = 5 * u; x.strokeStyle = INK; x.stroke();
      x.beginPath(); x.roundRect(cx - rr, cy - rr, rr * 2, rr * 2, 12 * u); x.fillStyle = '#e9f8f1'; x.fill(); x.stroke(); }
    return { canvas: c, g, top };
  }
  function daisy(x, cx, cy, r) {
    x.lineWidth = r * 0.12; x.strokeStyle = INK;
    for (let p = 0; p < 5; p++) { const a = p / 5 * Math.PI * 2 - Math.PI / 2; x.beginPath(); x.ellipse(cx + Math.cos(a) * r * .6, cy + Math.sin(a) * r * .6, r * .48, r * .34, a, 0, 7); x.fillStyle = '#fff'; x.fill(); x.stroke(); }
    x.beginPath(); x.arc(cx, cy, r * .34, 0, 7); x.fillStyle = '#ffd84f'; x.fill(); x.stroke();
  }

  function puff(v) {
    seed = 1300 + v * 29;
    const c = mk(256, 256), x = c.getContext('2d');
    blobPath(x, 128, 128, 112, 0.10, 16); x.fillStyle = '#ffffff'; x.fill();
    x.save(); blobPath(x, 128, 128, 112, 0.10, 16); x.clip();
    x.fillStyle = '#ebe4fb'; x.beginPath(); x.arc(150, 152, 112, 0, 7); x.arc(118, 116, 104, 0, 7, true); x.fill('evenodd');
    x.fillStyle = 'rgba(214,202,245,.9)'; x.beginPath(); x.ellipse(170, 196, 90, 42, -0.6, 0, 7); x.fill();
    x.fillStyle = 'rgba(255,255,255,1)'; x.beginPath(); x.ellipse(98, 86, 36, 22, -0.6, 0, 7); x.fill();
    x.restore();
    blobPath(x, 128, 128, 112, 0.10, 16); x.lineWidth = 5; x.strokeStyle = 'rgba(176,160,222,.85)'; x.stroke();
    return c;
  }
  function glow() {
    const c = mk(128, 128), x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 62); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128); return c;
  }
  function build() {
    return {
      tree: [0, 1, 2].map(tree), mountain: [0, 1, 2].map(mountain), mesa: [0, 1, 2].map(mesa), rock: [0, 1, 2].map(rock),
      flower: [0, 1, 2].map(flower), cloud: [0, 1, 2].map(cloud), tower: [tower()], station: [station()], orb: orb(), puff: [0, 1, 2].map(puff), glow: glow(),
    };
  }
  window.PPF_ART = { build, shipViews, placeholderShip, cockpit, daisy, INK };
})();
