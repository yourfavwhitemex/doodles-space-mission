// Pastel Planet Flyers — loads the Draco-compressed nature models (models/*.glb) and recolours them pastel.
// The Draco decoder comes from a CDN at runtime; if anything fails the game keeps its built-in 3D trees and rocks.
(function () {
  'use strict';
  const LIST = {
    tree: ['tree-01', 'tree-02', 'tree-04', 'tree-05', 'tree-07', 'tree-08', 'tree-10', 'tree-13', 'pack-tree-01', 'pack-tree-02', 'pack-tree-04'],
    pine: ['pine-03', 'pine-05', 'pine-06', 'pine-08', 'pine-09', 'pine-11', 'pine-12', 'pine-14'],
    rock: ['rock-02-2', 'rock-03', 'rock-04', 'rock-05', 'rock-06'],
    flower: ['flower-01', 'flower-02', 'flower-03', 'flower-04'],
    grass: ['grass-01', 'grass-02', 'grass-03', 'grass-04', 'grass-05', 'grass-07', 'grass-08', 'grass-09', 'grass-10', 'grass-11', 'grass-12', 'grass-13', 'grass-14'],
    bush: ['bramble', 'pack-plant-01', 'pack-plant-02', 'pack-plant-03', 'pack-plant-05', 'plant-03', 'plant-ruin-03'],
    log: ['long-wood-pile', 'wood-log-02'],
  };
  const DECODERS = [
    'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/draco_decoder.js',
    'https://unpkg.com/three@0.160.0/examples/jsm/libs/draco/draco_decoder.js',
  ];
  const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  // pastel palettes per category: [dark, light] for foliage, trunk and stone
  const PAL = {
    tree: [hex('#ea7fbf'), hex('#ffc3e4')], pine: [hex('#c784d6'), hex('#f0b8f0')], grass: [hex('#f19acb'), hex('#ffd3ea')],
    bush: [hex('#e98fc8'), hex('#ffcde9')], flower: [hex('#f19acb'), hex('#ffd3ea')],
    trunk: [hex('#a66f66'), hex('#d29a8a')], stone: [hex('#a996e0'), hex('#d8ccf8')], wood: [hex('#c08a78'), hex('#f1c3a6')],
  };

  function loadScript(src) {
    return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.async = true; if (/^https?:/.test(src)) s.crossOrigin = 'anonymous';
      s.onload = () => res(); s.onerror = () => rej(new Error('script ' + src)); document.head.appendChild(s); });
  }
  async function getDecoder() {
    if (!window.DracoDecoderModule) {
      let ok = false;
      for (const u of DECODERS) { try { await loadScript(u); if (window.DracoDecoderModule) { ok = true; break; } } catch (e) { /* try next */ } }
      if (!ok) throw new Error('no Draco decoder');
    }
    return new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error('decoder timeout')), 20000);
      const done = (m) => { clearTimeout(t); res({ M: m }); }; // wrap: the module object may be thenable
      const r = window.DracoDecoderModule({ onModuleLoaded: done });
      if (r && typeof r.then === 'function' && !r.Decoder) r.then(done, rej);
    });
  }

  function chunks(buf) {
    const dv = new DataView(buf); if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a GLB');
    let off = 12, json = null, bin = null;
    while (off < buf.byteLength) { const len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true);
      if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, off + 8, len)));
      else if (type === 0x004e4942) bin = new Uint8Array(buf, off + 8, len);
      off += 8 + len; }
    return { json, bin };
  }
  const view = (g, i) => { const bv = g.json.bufferViews[i]; return g.bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength); };

  function decodePrim(M, g, prim) {
    const ext = prim.extensions && prim.extensions.KHR_draco_mesh_compression;
    if (!ext) throw new Error('expected Draco primitive');
    const data = view(g, ext.bufferView);
    const dec = new M.Decoder(), db = new M.DecoderBuffer(); db.Init(new Int8Array(data.buffer, data.byteOffset, data.byteLength), data.byteLength);
    const mesh = new M.Mesh(); const st = dec.DecodeBufferToMesh(db, mesh);
    if (!st.ok() || mesh.ptr === 0) throw new Error('Draco decode failed');
    const np = mesh.num_points(), nf = mesh.num_faces();
    const attr = (id, nc) => { if (id == null) return null; const a = dec.GetAttributeByUniqueId(mesh, id); const fa = new M.DracoFloat32Array();
      dec.GetAttributeFloatForAllPoints(mesh, a, fa); const out = new Float32Array(np * nc); for (let i = 0; i < out.length; i++) out[i] = fa.GetValue(i); M.destroy(fa); return out; };
    const p = attr(ext.attributes.POSITION, 3), n = attr(ext.attributes.NORMAL, 3), uv = attr(ext.attributes.TEXCOORD_0, 2);
    const idx = new Uint32Array(nf * 3), ia = new M.DracoInt32Array();
    for (let f = 0; f < nf; f++) { dec.GetFaceFromMesh(mesh, f, ia); idx[f * 3] = ia.GetValue(0); idx[f * 3 + 1] = ia.GetValue(1); idx[f * 3 + 2] = ia.GetValue(2); }
    M.destroy(ia); M.destroy(mesh); M.destroy(db); M.destroy(dec);
    return { p, n, uv, idx, np };
  }

  // flat normals if the file has none
  function normals(m) {
    const n = new Float32Array(m.np * 3);
    for (let t = 0; t < m.idx.length; t += 3) { const a = m.idx[t] * 3, b = m.idx[t + 1] * 3, c = m.idx[t + 2] * 3, P = m.p;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx; for (const k of [a, b, c]) { n[k] += fx; n[k + 1] += fy; n[k + 2] += fz; } }
    for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
    return n;
  }

  function rgb2hsv(r, g, b) { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0;
    if (d > 1e-5) { if (mx === r) h = ((g - b) / d + 6) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; }
    return [h, mx ? d / mx : 0, mx]; }

  // pastel recolour of one texel, by model category
  function recolour(cat, c) {
    const [h, s, v] = rgb2hsv(c[0], c[1], c[2]); const lum = Math.min(1, Math.max(0, (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) * 1.35));
    const pick = (pal) => mix(PAL[pal][0], PAL[pal][1], lum);
    if (cat === 'rock') return pick('stone');
    if (cat === 'log') return pick('wood');
    if (s < 0.16) return pick('stone');
    if (h >= 55 && h < 190) return pick(cat in PAL ? cat : 'tree'); // foliage
    if (h < 55 && v < 0.75) return pick('trunk'); // bark / wood
    return mix(c, [1, 1, 1], 0.42); // petals and anything else: just soften
  }

  async function loadTexture(g) {
    const img = g.json.images && g.json.images[0]; if (!img) return null;
    const blob = new Blob([view(g, img.bufferView)], { type: img.mimeType || 'image/jpeg' });
    const bmp = await createImageBitmap(blob); const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height;
    const cx = cv.getContext('2d'); cx.drawImage(bmp, 0, 0); return { w: cv.width, h: cv.height, d: cx.getImageData(0, 0, cv.width, cv.height).data };
  }
  function sample(tex, u, v) {
    if (!tex) return [0.5, 0.8, 0.5];
    u -= Math.floor(u); v -= Math.floor(v); const x = Math.min(tex.w - 1, (u * tex.w) | 0), y = Math.min(tex.h - 1, (v * tex.h) | 0), i = (y * tex.w + x) * 4;
    return [tex.d[i] / 255, tex.d[i + 1] / 255, tex.d[i + 2] / 255];
  }

  // models ship inside js/nature.js as base64 (the host cannot serve .glb files); fall back to models/*.glb
  async function fetchModel(base, name) {
    const b64 = window.PPF_NATURE && window.PPF_NATURE[name];
    if (b64) { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; }
    const r = await fetch((base || 'models/') + name + '.glb'); if (!r.ok) throw new Error('missing ' + name); return r.arrayBuffer();
  }
  // OBJ-converted pack: already recoloured, just unpack
  function b64(str, T) { const bin = atob(str), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new T(u.buffer); }
  function fromMeshPack(pack) {
    const out = {};
    for (const cat in pack) out[cat] = pack[cat].map((e) => {
      const q = b64(e.p, Uint16Array), n8 = b64(e.nr, Int8Array), c8 = b64(e.c, Uint8Array), idx = b64(e.i, Uint16Array), np = e.n;
      const p = new Float32Array(np * 3), n = new Float32Array(np * 3), c = new Float32Array(np * 3);
      for (let i = 0; i < np * 3; i++) { const k = i % 3; p[i] = e.lo[k] + q[i] / 65535 * (e.hi[k] - e.lo[k]); n[i] = n8[i] / 127; c[i] = c8[i] / 255; }
      return { name: e.name, cat, np, p, n, c, idx, min: e.lo.slice(), max: e.hi.slice() };
    });
    return out;
  }
  let pending = null;
  function load(base) {
    if (pending) return pending;
    pending = (async () => {
      if (!window.PPF_NATURE_MESH && !window.PPF_NATURE) { try { await loadScript('js/nature.js'); } catch (e) { /* none */ } }
      if (!window.PPF_KENNEY_MESH) { try { await loadScript('js/kenney.js'); } catch (e) { /* optional pack */ } }
      if (window.PPF_NATURE_MESH) { const out = fromMeshPack(window.PPF_NATURE_MESH);
        if (window.PPF_KENNEY_MESH) { const k = fromMeshPack(window.PPF_KENNEY_MESH); out.kenney = k; } // Kenney Mini Forest, kept as its own set
        if (!window.PPF_KITS_MESH) { try { await loadScript('js/kits.js'); } catch (e) { /* optional */ } }
        if (window.PPF_KITS_MESH) out.kits = fromMeshPack(window.PPF_KITS_MESH); // Kenney Fantasy Town + Survival kits
        return out; }
      const { M } = await getDecoder();
      const out = {}; let tex = null, texKey = null, count = 0;
      for (const cat in LIST) {
        out[cat] = [];
        for (const name of LIST[cat]) {
          try {
            const g = chunks(await fetchModel(base, name)); if (!g.json) continue;
            const img = g.json.images && g.json.images[0], key = img ? view(g, img.bufferView).byteLength : 0;
            if (!tex || key !== texKey) { tex = await loadTexture(g); texKey = key; }
            const parts = [];
            for (const mesh of g.json.meshes) for (const prim of mesh.primitives) parts.push(decodePrim(M, g, prim));
            // merge primitives
            let np = 0, ni = 0; for (const q of parts) { np += q.np; ni += q.idx.length; }
            const m = { name, cat, np, p: new Float32Array(np * 3), n: new Float32Array(np * 3), c: new Float32Array(np * 3), idx: new Uint32Array(ni), min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] };
            let vo = 0, io = 0;
            for (const q of parts) {
              const nn = q.n || normals(q);
              for (let i = 0; i < q.np; i++) {
                for (let k = 0; k < 3; k++) { const v = q.p[i * 3 + k]; m.p[(vo + i) * 3 + k] = v; m.n[(vo + i) * 3 + k] = nn[i * 3 + k]; if (v < m.min[k]) m.min[k] = v; if (v > m.max[k]) m.max[k] = v; }
                const col = recolour(cat, q.uv ? sample(tex, q.uv[i * 2], q.uv[i * 2 + 1]) : [0.5, 0.8, 0.5]);
                m.c[(vo + i) * 3] = col[0]; m.c[(vo + i) * 3 + 1] = col[1]; m.c[(vo + i) * 3 + 2] = col[2];
              }
              for (let t = 0; t < q.idx.length; t++) m.idx[io + t] = q.idx[t] + vo;
              vo += q.np; io += q.idx.length;
            }
            out[cat].push(m); count++;
          } catch (e) { console.warn('[PPF] model', name, e.message); }
        }
      }
      if (!count) throw new Error('no models decoded');
      return out;
    })();
    return pending;
  }
  window.PPF_ASSETS = { load, LIST, recolour };
})();
