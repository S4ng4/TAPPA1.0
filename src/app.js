(() => {
  'use strict';
  const D = document, W = window, L = location, R = W.TappaRouter, G = GRAPH, S = STOPS;
  const $ = id => D.getElementById(id), M = o => Object.assign(Object.create(null), o || {}), on = (el, ev, fn) => el.addEventListener(ev, fn);
  const app = $('app'), cW = $('canvas-wrap'), m2 = $('map2d-wrap'), fT = $('floor-tabs'), sIn = $('search-input'), sRs = $('search-results'), live = $('live-status');
  const wf = $('btn-wayfinder'), pNm = $('header-pos-name'), pMt = $('header-pos-meta'), rSf = $('btn-stepfree'), rVm = $('btn-viewmode');
  const bd = $('wayfinder-backdrop'), sh = $('wayfinder-sheet'), sBd = $('sheet-body'), cBt = $('btn-sheet-close'), bg = [D.querySelector('header'), $('stage'), $('hud-rail'), app];

  const ND = M(), SI = M();
  G.nodes.forEach(n => { ND[n.id] = n; });
  const FL = [...new Set(G.nodes.map(n => n.floor))].sort((a, b) => a - b), fL = f => f ? String(f) : 'G';
  const LN = G.lines[Object.keys(G.lines)[0]], SN = LN.stops, tot = S.length, Z3 = G.zones3d || [];
  SN.forEach((id, i) => { SI[id] = i; });
  const PI = ['58e04fba7a35231a50c3ab1718ab93ece183e4bd', 'f051b76e0969f7cbfb2712c2d131507c25e44bbe', '313d26247e3ad3b144088acf6433a76180002105', '877ace1ff77cd5a29fe5be6e69ce082d7e0acc79'];

  const gLS = k => { try { return localStorage.getItem(k); } catch (_) { return null; } }, sLS = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };
  const ldV = () => { try { const a = JSON.parse(gLS('tappa_visited') || '[]'); return new Set(Array.isArray(a) ? a.filter(n => Number.isInteger(n) && n >= 1 && n <= tot) : []); } catch (_) { return new Set(); } };
  const svV = () => sLS('tappa_visited', JSON.stringify([...vis].sort((a, b) => a - b)));

  let pos = ND['ENT-E'] ? 'ENT-E' : G.nodes[0].id, sf = gLS('tappa_stepFree') === '1', vis = ldV();
  let fSel = 'all', gap = 10, m2d = false, h3d = false, exp = false, selZ = null, selN = null, selG = null, tTab = 'stops', sOp = false, lTr = null, lH = null;
  let navS = { k: '', act: null, chk: new Set() }, cRt = null, cTgt = null, cHl = null, cMs = [];

  const E = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const nH = h => !h || h === '#' ? '' : h[0] === '#' ? h : '#' + h;
  const AL = s => ` aria-label="${E(s)}"`, DN = id => ` data-n="${E(id)}"`, DS = n => ` data-s="${n}"`, SCH = 'Schematic 3D & PMA map — verify on site.';
  const B = (c, id, a, t, ex) => `<button type="button" class="${c}" id="${id}" data-a="${a}"${ex || ''}>${t}</button>`;
  const Bt = (v, id, a, t, ex) => B('pb btn' + (v ? ' ' + v : ''), id, a, t, ex);
  const TB = (id, on, a, k, v, t) => B('pb tn' + (on ? ' on' : ''), id, a, t, ` role="tab" aria-selected="${on}" data-${k}="${v}"`);
  const DV = (c, h) => `<div class="${c}">${h}</div>`, SP = (c, h) => `<span class="${c}">${h}</span>`, MP = (t, c) => SP('mp tn' + (c ? ' ' + c : ''), t);
  const RW = h => DV('row', h), MT = h => DV('meta', h), HD = (k, t, r) => DV('fb', `<div>${DV('k', k)}<h1>${E(t)}</h1></div>${r || ''}`);
  const SW = (id, sub) => DV('fb sw', `<div><strong>Step-free</strong>${SP('sm db', sub)}</div>` + B('pb sw-btn', id, 'sf', sf ? 'ON' : 'OFF', ` role="switch" aria-checked="${sf}"`));
  const fr = (a, b) => R.findRoute(G, a, b, { stepFree: sf }), lr = s => R.lineRoute(G, s, { stepFree: sf });
  const say = m => { live.textContent = ''; setTimeout(() => { live.textContent = m; }, 20); };
  const mkV = n => { if (n >= 1 && n <= tot && !vis.has(n)) { vis.add(n); svV(); } };

  const GL = M({ 'ENT-E': 'E', WEST: 'W', 'ENT-N': 'N', MOD1: 'M', ASIA1: 'A', DORR2: 'D', PERIOD3: 'P', FORUM: 'F', KIDS0: 'K', SPEC1: 'SX', PHOTO1: 'PH' });
  const pGl = n => GL[n.id] || (n.type === 'cafe' ? 'C' : n.type === 'store' ? 'S' : n.type === 'poi' ? 'WC' : '•');
  const ICO = M({ start: '●', arrive: '✓', stairs: '⇅', elevator: '↕', left: '↰', right: '↱', 'bear-left': '↖', 'bear-right': '↗', back: '↩' });
  const near = (o, ids) => (ids || G.destinations).filter(id => ND[id] && id !== o).map(id => ({ id, n: ND[id], r: fr(o, id) })).filter(x => x.r).sort((a, b) => a.r.distance_m - b.r.distance_m);
  const dCh = (p, id, o) => { const n = ND[id], h = id === o, rt = h ? null : fr(o, id); return B(`pb chip${h ? ' here' : ''}`, `${p}-${E(id)}`, 'np', `<span>${E(n.name)}</span>${SP('cd tn', E(h ? 'Here' : rt ? `${rt.distance_m} m · F${fL(n.floor)}` : `F${fL(n.floor)}`))}`, DN(id)); };
  const qCh = (p, o) => ['cafe', 'store', 'poi', 'entrance'].map(t => near(o, G.destinations.filter(id => ND[id]?.type === t))[0]).filter(Boolean).map(x => dCh(p, x.id, o)).join('');

  /* 3D Engine */
  const F3 = [[696, 441, 1], [671, 1300, 1.158], [695, 490, 1], [695, 1385, 1]], TR = { transparent: true };
  const n3 = (n, yo) => [(n.floor === 1 ? (n.x - 234) * .295 : (n.x - 237) * .283), n.floor * gap + (yo || 0), (n.y - 176) * .288];
  const S3 = { ok: false, grps: {}, zm: [], pm: [], bds: [], pts: [], fly: null };
  let T;
  const v3 = (x, y, z) => new T.Vector3(x, y, z), bm = (c, o) => new T.MeshBasicMaterial(Object.assign({ color: c }, o));
  const addM = (g, geo, mat, x, y, z) => { const m = new T.Mesh(geo, mat); if (x !== undefined) m.position.set(x, y, z); g.add(m); return m; };
  const mkT = (w, h, fn) => { const c = D.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.minFilter = T.LinearFilter; return t; };
  const mkSp = (tx, sx, sy, ro) => { const sp = new T.Sprite(new T.SpriteMaterial({ map: tx, depthTest: false, transparent: true })); sp.scale.set(sx, sy, 1); sp.renderOrder = ro; return sp; };
  const mkL = (txt, sc, bgC, fgC) => mkSp(mkT(512, 72, (x, w, h) => {
    let fs = 38; do { x.font = `700 ${fs}px sans-serif`; fs -= 2; } while (x.measureText(txt).width > w - 40 && fs > 14);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    if (bgC) { const bw = Math.min(w - 8, x.measureText(txt).width + 44), bx = (w - bw) / 2; x.fillStyle = bgC; x.beginPath(); x.roundRect ? x.roundRect(bx, 10, bw, h - 20, 26) : x.rect(bx, 10, bw, h - 20); x.fill(); }
    else { x.lineWidth = 8; x.strokeStyle = 'rgba(255,255,255,.94)'; x.strokeText(txt, w / 2, h / 2); }
    x.fillStyle = fgC || '#111110'; x.fillText(txt, w / 2, h / 2 + 1);
  }), sc * 7.1, sc, 14);
  const mkP = (txt, st) => { const s = st === 'poi' ? 4.4 : 5.4; return mkSp(mkT(128, 128, x => {
    x.beginPath(); x.arc(64, 64, 52, 0, 6.29); x.fillStyle = 'rgba(17,17,16,.18)'; x.fill();
    x.beginPath(); x.arc(64, 64, 46, 0, 6.29); x.fillStyle = st === 'cur' ? '#c8102e' : st === 'poi' ? '#fdfdfa' : '#fff'; x.fill();
    x.lineWidth = st === 'tgt' ? 12 : st === 'vis' ? 10 : 8; x.strokeStyle = st === 'cur' || st === 'tgt' || st === 'vis' ? '#c8102e' : '#111110'; x.stroke();
    x.fillStyle = st === 'cur' ? '#fff' : '#111110'; x.font = `800 ${txt.length > 1 ? 38 : 48}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 64, 66);
  }), s, s, 18); };

  function init3D() {
    T = W.THREE; if (!T?.OrbitControls || !T.WebGLRenderer) return false;
    try {
      const sc = new T.Scene(), cam = new T.PerspectiveCamera(42, 1, .5, 900), ren = new T.WebGLRenderer({ antialias: true, alpha: true });
      ren.setPixelRatio(Math.min(W.devicePixelRatio || 1, 2)); cW.innerHTML = ''; cW.appendChild(ren.domElement);
      const ctl = new T.OrbitControls(cam, ren.domElement);
      ctl.enableDamping = true; ctl.dampingFactor = .08; ctl.maxPolarAngle = 1.52; ctl.minDistance = 24; ctl.maxDistance = 320;
      on(ctl, 'start', () => { S3.fly = null; });
      sc.add(new T.HemisphereLight(0xffffff, 0x8d959b, .96));
      const dl = new T.DirectionalLight(0xffffff, .52); dl.position.set(45, 90, 35); sc.add(dl);
      const gr = new T.GridHelper(130, 26, 0xc8c5bc, 0xdddad1); gr.position.set(0, -.3, -4); Object.assign(gr.material, TR, { opacity: .45 }); sc.add(gr);
      FL.forEach(f => { const g = new T.Group(); sc.add(g); S3.grps[f] = g; const tg = mkL('FLOOR ' + fL(f), 2.3, '#111110', '#fff'); tg.position.set(-48, 2.2, 4); g.add(tg); });
      Z3.forEach((z, idx) => {
        const [cx, cy, s] = F3[z.f], h = 2.2 + (z.e || 0), [x1, y1, x2, y2] = z.b, geo = new T.BoxGeometry((x2 - x1) * s * .1, h, (y2 - y1) * s * .1);
        const m = addM(S3.grps[z.f], geo, new T.MeshLambertMaterial(Object.assign({ color: z.c }, TR)), ((x1 + x2) / 2 - cx) * s * .1, h / 2, ((y1 + y2) / 2 - cy) * s * .1);
        const ed = new T.LineSegments(new T.EdgesGeometry(geo), new T.LineBasicMaterial(Object.assign({ color: 0x263138, opacity: .5 }, TR))); m.add(ed);
        const lb = mkL(z.n.replace(/ \(.*\)/, ''), 1.65); lb.position.set(m.position.x, h + 1.4, m.position.z); lb.visible = false; S3.grps[z.f].add(lb);
        m.userData = { idx, z, ed, lb }; S3.zm.push(m);
      });
      S3.rg = new T.Group(); S3.mg = new T.Group(); sc.add(S3.rg, S3.mg);
      Object.assign(S3, { ok: true, sc, cam, ren, ctl });
      const ray = new T.Raycaster(); let dn = null;
      on(ren.domElement, 'pointerdown', e => { dn = [e.clientX, e.clientY]; });
      on(ren.domElement, 'pointerup', e => {
        if (!dn || Math.hypot(e.clientX - dn[0], e.clientY - dn[1]) > 7) return;
        const r = ren.domElement.getBoundingClientRect();
        ray.setFromCamera({ x: (e.clientX - r.left) / r.width * 2 - 1, y: -(e.clientY - r.top) / r.height * 2 + 1 }, cam);
        const ph = ray.intersectObjects(S3.pm.filter(o => o.visible), false)[0];
        if (ph) { const u = ph.object.userData; return u.stop ? tapS(u.stop) : u.nid && selNode(u.nid); }
        const zh = ray.intersectObjects(S3.zm.filter(m => fSel === 'all' || m.userData.z.f === fSel), false)[0];
        if (zh) return selZone(zh.object.userData.idx);
        if (selZ !== null || selN !== null) { clrS(); cTgt = null; sync3D(); rDock(); }
      });
      rs3D(); on(W, 'resize', rs3D); flyDef('all', true);
      (function loop(ts) {
        requestAnimationFrame(loop); if (!S3.ok || m2d) return;
        const t = ts * .001;
        if (S3.fly) { ctl.target.lerp(S3.fly.t, .11); cam.position.lerp(S3.fly.p, .09); if (ctl.target.distanceTo(S3.fly.t) < .25 && cam.position.distanceTo(S3.fly.p) < .5) S3.fly = null; }
        if (S3.yr) { const ph = (t * .85) % 1, s = 1 + ph * 2.4; S3.yr.scale.set(s, s, 1); S3.yr.material.opacity = (1 - ph) * .72; }
        if (S3.bds.length && S3.pts.length > 1) S3.bds.forEach((b, i) => { const u = (t * .22 + i / S3.bds.length) % 1, fi = u * (S3.pts.length - 1), i0 = Math.floor(fi); b.position.lerpVectors(S3.pts[i0], S3.pts[Math.min(S3.pts.length - 1, i0 + 1)], fi - i0); });
        ctl.update(); ren.render(sc, cam);
      })(0);
      return true;
    } catch (_) { return false; }
  }
  const rs3D = () => { if (!S3.ok) return; const w = cW.clientWidth || W.innerWidth, h = cW.clientHeight || W.innerHeight; S3.ren.setSize(w, h, false); S3.cam.aspect = w / h; S3.cam.updateProjectionMatrix(); };
  function flyTo(tx, ty, tz, dm, imm) {
    if (!S3.ok) return;
    const w = cW.clientWidth || W.innerWidth, h = cW.clientHeight || W.innerHeight, d = Math.min(250, Math.max(108, 106 / Math.min(1, w / Math.max(1, h) * 1.12))) * (dm || 1), dx = W.innerWidth >= 900 ? -11 : 0;
    const t = v3(tx + dx, ty, tz), p = v3(tx + dx + d * .22, ty + d * .68, tz + d * .86);
    if (imm) { S3.ctl.target.copy(t); S3.cam.position.copy(p); S3.fly = null; S3.ctl.update(); } else S3.fly = { t, p };
  }
  const flyDef = (f, imm) => f === 'all' ? flyTo(0, gap * 1.45, -3, W.innerWidth < 600 ? 1.24 : 1.05, imm) : flyTo(0, f * gap + 2, -2, W.innerWidth < 600 ? .95 : .78, imm);
  const flyNd = (id, dm) => { if (ND[id]) flyTo(...n3(ND[id], 2.5), dm || .62); };
  const clrG = g => { while (g.children.length) { const c = g.children[0]; g.remove(c); c.geometry?.dispose(); c.material?.map?.dispose(); c.material?.dispose(); } };

  function sync3D() {
    if (!S3.ok) return;
    FL.forEach(f => { S3.grps[f].position.y = f * gap; });
    S3.zm.forEach(m => { const z = m.userData.z, on = fSel === 'all' || fSel === z.f; m.material.opacity = on ? 1 : .1; m.userData.ed.material.opacity = on ? .52 : .05; m.userData.lb.visible = fSel !== 'all' && z.f === fSel; m.material.emissive.setHex(selZ === m.userData.idx ? 0x3b1f23 : 0); });
    clrG(S3.mg); S3.pm = []; S3.yr = null;
    SN.forEach((id, i) => {
      const n = ND[id]; if (!n || (fSel !== 'all' && fSel !== n.floor && id !== pos && id !== cTgt)) return;
      const [x, y, z] = n3(n, 2.2), st = id === pos ? 'cur' : id === cTgt ? 'tgt' : vis.has(i + 1) ? 'vis' : 'd', sp = mkP(String(i + 1), st);
      sp.position.set(x, y + 3.2, z); sp.userData = { stop: i + 1, nid: id }; S3.mg.add(sp, new T.Line(new T.BufferGeometry().setFromPoints([v3(x, y, z), v3(x, y + 2.6, z)]), new T.LineBasicMaterial({ color: st === 'cur' ? 0xc8102e : 0x111110 }))); S3.pm.push(sp);
    });
    G.destinations.forEach(id => {
      const n = ND[id]; if (!n || SI[id] !== undefined || id === pos || (fSel !== 'all' && fSel !== n.floor && id !== cTgt && id !== selN)) return;
      const [x, y, z] = n3(n, 2.2), sp = mkP(pGl(n), id === cTgt || id === selN ? 'tgt' : 'poi'); sp.position.set(x, y + 2.6, z); sp.userData = { nid: id }; S3.mg.add(sp); S3.pm.push(sp);
    });
    const sg = (r, s) => new T.SphereGeometry(r, s || 8, s || 8);
    if (ND[pos]) {
      const [x, y, z] = n3(ND[pos], 2.35);
      addM(S3.mg, sg(1.25, 14), bm(0xc8102e), x, y + 1.1, z);
      S3.yr = addM(S3.mg, new T.RingGeometry(1.4, 2.3, 24), bm(0xc8102e, { side: T.DoubleSide, transparent: true, opacity: .65 }), x, y + .15, z); S3.yr.rotation.x = -Math.PI / 2;
      const yl = mkL('YOU', 2, '#c8102e', '#fff'); yl.position.set(x, y + 5.6, z); S3.mg.add(yl);
    }
    if (cTgt && cTgt !== pos && SI[cTgt] === undefined && ND[cTgt]) { const [x, y, z] = n3(ND[cTgt], 2.4), tl = mkL('TARGET', 1.8, '#111110', '#fff'); tl.position.set(x, y + 5.2, z); S3.mg.add(tl); }
    clrG(S3.rg); S3.bds = []; S3.pts = [];
    const rt = cRt || lr(SN);
    if (rt?.path?.length > 1) {
      const ps = rt.path.map(id => ND[id]).filter(Boolean).map(n => v3(...n3(n, 2.75)));
      for (let i = 0; i < rt.path.length - 1; i++) {
        const na = ND[rt.path[i]], nb = ND[rt.path[i + 1]]; if (!na || !nb || ps[i].distanceTo(ps[i + 1]) < .05) continue;
        const v = na.floor !== nb.floor, hl = cHl?.edgeIndices?.includes(i), op = fSel === 'all' || na.floor === fSel || nb.floor === fSel || !!cRt ? 1 : .14;
        const col = hl ? 0x111110 : v && rt.edges?.[i]?.via === 'elevator' ? 0x0f5c6e : 0xc8102e, rad = hl ? .82 : v ? .55 : .44, mt = bm(col, { transparent: op < 1, opacity: op });
        addM(S3.rg, new T.TubeGeometry(new T.LineCurve3(ps[i], ps[i + 1]), 1, rad, 8, false), mt);
        addM(S3.rg, sg(rad), mt, ps[i].x, ps[i].y, ps[i].z);
      }
      if (cRt && ps.length > 1) { S3.pts = ps; for (let i = 0; i < 4; i++) S3.bds.push(addM(S3.rg, sg(.72, 10), bm(0xffffff), ps[0].x, ps[0].y, ps[0].z)); }
    }
  }

  /* 2D Fallback */
  const PG = (c, id, ar, ex, x, y, h) => `<g class="${c}" id="${id}" tabindex="0" role="button"${AL(ar)}${ex}><circle cx="${x}" cy="${y}" r="30" opacity="0"/>${h}</g>`;
  const pl = a => a.length > 1 ? `<polyline class="rl-w" points="${a.join(' ')}"/><polyline class="routeline" points="${a.join(' ')}"/>` : '';
  function svgMap(f, path, uid) {
    let s = `<svg class="floorplan" viewBox="0 0 400 280" role="img"${AL(`F${fL(f)} map`)}><rect class="fb-u" x="12" y="16" width="376" height="248" rx="6"/>${PI[f] ? `<image href="https://assets.philamuseum.org/images/r7hgx2l2/production/${PI[f]}-12800x7858.jpg?w=1200" x="0" y="34" width="400" height="246"/>` : ''}`;
    if (path) { let g = []; path.forEach(id => { const n = ND[id]; if (n?.floor === f) g.push(n.x + ',' + n.y); else { s += pl(g); g = []; } }); s += pl(g); }
    SN.forEach((id, i) => { const n = ND[id]; if (n?.floor !== f) return; const c = pos === id; if (c) s += `<circle class="pulse" cx="${n.x}" cy="${n.y}" r="10"/>`; s += PG(`pin${c ? ' cur' : ''}${cTgt === id ? ' target' : ''}${vis.has(i + 1) ? ' vis' : ''}`, `p2-${uid}-${E(id)}`, `Stop ${i + 1}`, ` data-a="s"${DS(i + 1)}`, n.x, n.y, `<circle class="face" cx="${n.x}" cy="${n.y}" r="10"/><text x="${n.x}" y="${n.y + 3.4}">${i + 1}</text>`); });
    if (pos && SI[pos] === undefined && ND[pos]?.floor === f) { const c = ND[pos], ty = Math.max(38, c.y - 20); s += `<circle class="pulse" cx="${c.x}" cy="${c.y}" r="9"/>` + PG('poi-pin is-you', `p2-${uid}-you`, 'You', ' data-a="sh"', c.x, c.y, `<circle cx="${c.x}" cy="${c.y}" r="7.5" fill="#c8102e" stroke="#fff" stroke-width="2"/><rect class="y-bg" x="${c.x - 15}" y="${ty}" width="30" height="12" rx="6"/><text class="y-t" x="${c.x}" y="${ty + 8.4}">YOU</text>`); }
    return s + '</svg>';
  }
  function r2D() {
    m2.hidden = !m2d; cW.hidden = m2d; D.body.classList.toggle('m2d', m2d); if (!m2d) return;
    const p = (cRt || lr(SN))?.path, pf = ND[pos].floor;
    m2.innerHTML = fSel === 'all' ? DV('fm-grid', [...FL].reverse().map(f => DV(`fm-card${f === pf ? ' here' : ''}`, DV('fm-hd', DV('k', `F${fL(f)}${f === pf ? ' · HERE' : ''}`) + B('pb b-s', 'b2f-' + fL(f), 'fl', `F${fL(f)} →`, ` data-f="${f}"`)) + svgMap(f, p, 'a' + fL(f)))).join('')) : DV('fm-card' + (fSel === pf ? ' here' : ''), svgMap(fSel, p, 's' + fL(fSel)));
  }

  /* HUD & Actions */
  const clrS = () => { selZ = selN = selG = null; };
  const upd = () => { uHUD(); sync3D(); r2D(); };
  function uHUD() {
    const n = ND[pos], pf = n?.floor;
    pNm.textContent = n ? n.name : pos; pMt.textContent = `F${n ? fL(pf) : '?'}${sf ? ' · SF' : ''}`;
    wf.setAttribute('aria-label', `Location: ${n ? n.name : pos}`);
    rSf.setAttribute('aria-checked', String(sf)); rVm.textContent = m2d ? '3D' : '2D'; rVm.disabled = !h3d;
    fT.innerHTML = TB('tab-floor-all', fSel === 'all', 'fl', 'f', 'all', 'All') + FL.map(f => TB('tab-floor-' + fL(f), fSel === f, 'fl', 'f', f, `${f === pf ? '<span class="ty" aria-hidden="true"></span>' : ''}<span>${fL(f)}</span>`)).join('');
  }
  const go = h => { const t = nH(h); if (nH(L.hash) === t) return render({ top: true }); if (!t && history.pushState) { try { history.pushState(null, '', L.pathname + L.search); return render({ top: true }); } catch (_) {} } L.hash = t; };
  const tapS = n => { if (n >= 1 && n <= tot) { pos = SN[n - 1]; mkV(n); clrS(); go('#s' + n); } };
  const setP = (id, rr) => { if (!ND[id]) return; pos = id; if (SI[id] !== undefined) mkV(SI[id] + 1); clrS(); uHUD(); say(`Position: ${ND[id].name}`); if (rr) render({ top: false }); };
  const setSF = v => { sf = !!v; sLS('tappa_stepFree', sf ? '1' : '0'); uHUD(); say('Step-free ' + (sf ? 'on' : 'off')); if (sOp) { const sid = D.activeElement?.id; rSheet(); if (sid) $(sid)?.focus({ preventScroll: true }); } render({ top: false }); };
  function selZone(idx, gal) { const z = Z3[idx]; if (!z) return; selZ = idx; selN = z.node; selG = gal || null; fSel = z.f; cRt = cHl = null; cTgt = z.node; upd(); rDock(); const m = S3.zm[idx]; if (m && S3.ok) { const v = v3(0, 0, 0); m.getWorldPosition(v); flyTo(v.x, v.y + 1.5, v.z, .68); } }
  function selNode(id) { if (!ND[id]) return; selN = id; selZ = Z3.findIndex(z => z.node === id && z.f === ND[id].floor); if (selZ < 0) selZ = null; selG = cRt = cHl = null; cTgt = id; fSel = ND[id].floor; upd(); rDock(); flyNd(id, .64); }

  /* Dock Views */
  const A0 = ' aria-hidden="true"';
  const gSld = () => h3d ? `<label class="sl-bar" for="slider-gap"><span>Floor spacing</span><input id="slider-gap" type="range" min="3" max="22" value="${gap}"><span class="tn" id="gap-val">${gap}</span></label>` : '';
  const xBt = () => B('pb exp-btn', 'btn-dock-toggle', 'ex', exp ? '⌄' : '⌃', AL(exp ? 'Collapse' : 'Expand'));
  const lBar = cur => `<nav class="lb-sc"${AL('Line 1')}>${DV('linebar', S.map((s, i) => { const n = i + 1, c = i === cur, v = vis.has(n); return B(`stn${c ? ' cur' : v ? ' done' : ''}${i > 0 && vis.has(n - 1) && v ? ' l' : ''}${i < tot - 1 && v && vis.has(n + 1) ? ' r' : ''}`, 'linebar-stop-' + n, 's', `<span class="sd"${A0}></span>` + SP('sn tn', n), `${c ? ' aria-current="step"' : ''}${AL('Stop ' + n)}${DS(n)}`); }).join(''))}</nav>`;

  function rDock() {
    D.body.classList.remove('overlay'); app.classList.toggle('exp', exp);
    const full = lr(SN), cn = ND[pos];
    if (selN && ND[selN]) {
      const z = selZ !== null ? Z3[selZ] : null, tn = ND[selN], rt = selN === pos ? null : fr(pos, selN), ttl = z ? z.n : tn.name;
      D.title = `${ttl} — TAPPA 3D`;
      app.innerHTML = HD(`Floor ${fL(tn.floor)}${rt ? ` · ${rt.distance_m} m` : ' · Here'}`, ttl, B('pb scls', 'btn-sel-close', 'cs', '✕', AL('Close'))) +
        `<p class="sm">${E((z ? z.d : tn.name) + (selG ? ` · Gallery ${selG}` : ''))}</p>` +
        MT((rt ? MP(`${rt.distance_m} m · ~${rt.minutes} min`, 'acc') : MP('You are here', 'acc')) + (SI[selN] !== undefined ? MP(`Stop ${SI[selN] + 1}`) : '')) +
        RW((selN !== pos ? Bt('b-r', 'btn-sel-nav', 'np', `Navigate (${rt ? rt.distance_m + ' m' : ''}) →`, DN(selN)) : '') + (SI[selN] !== undefined ? Bt('b-i', 'btn-sel-stop', 's', `Stop ${SI[selN] + 1}`, DS(SI[selN] + 1)) : Bt('', 'btn-sel-pos', 'p', 'I\u2019m here', DN(selN)))) + gSld();
      return;
    }
    D.title = fSel === 'all' ? 'TAPPA — PMA 3D Map' : `Floor ${fL(fSel)} — TAPPA 3D`;
    app.innerHTML = HD(`PMA · ${fSel === 'all' ? 'All 4 Floors' : 'Floor ' + fL(fSel)}`, fSel === 'all' ? 'Interactive 3D Museum' : `Floor ${fL(fSel)} Map`, xBt()) +
      `<p class="sm">Drag to orbit, zoom, tap any zone. At <strong>${E(cn.name)}</strong> (F${fL(cn.floor)}).</p>` +
      MT(MP(tot + ' stops') + (full ? MP(`${full.distance_m} m · ~${full.minutes} min`) : '') + MP(sf ? 'Step-free' : '4 floors', sf ? 'acc' : 'sub') + (vis.size ? MP(`${vis.size}/${tot} visited`, 'acc') : '')) +
      RW(Bt('b-r', 'btn-start-tour', 's', 'Start Line 1 →', DS(1)) + Bt('', 'btn-toggle-stops', 'ex', exp ? 'Hide stops' : 'All 10 stops')) + gSld() +
      (exp || W.innerWidth >= 900 ? DV('ssec', `<h3>${E(LN.name)}</h3><ul class="sl">${S.map((s, i) => { const sn = i + 1, id = SN[i], n = ND[id], cur = pos === id, b = cur ? 'Here' : !i ? (fr(pos, id)?.distance_m || '') + ' m' : '+' + (fr(SN[i - 1], id)?.distance_m || '') + ' m'; return `<li>${B(`sr${cur ? ' cur' : ''}${vis.has(sn) ? ' vis' : ''}`, 'home-stop-' + sn, 's', SP('fb w100', SP('sr-n tn', `STOP ${sn} · G.${E(s.gallery)} · F${fL(n.floor)}`) + SP('sr-l tn', E(b))) + SP('sr-t', E(s.title)) + SP('sr-g', E(s.artist)), DS(sn))}</li>`; }).join('')}</ul>`) + DV('ssec', `<h3>Go anywhere · from ${E(cn.name)}</h3>${DV('chips', G.destinations.map(id => dCh('home-dest', id, pos)).join(''))}`) + DV('calib', SCH) : DV('chips', qCh('quick-dest', pos)));
  }

  function rStop(i) {
    D.body.classList.remove('overlay');
    const s = S[i], sn = i + 1, id = SN[i], last = i === tot - 1, nid = last ? null : SN[i + 1], leg = nid ? fr(id, nid) : null, stp = leg ? R.stepsFor(G, leg) : [];
    cRt = leg; cTgt = nid; cHl = null; clrS(); fSel = leg && ND[nid].floor !== ND[id].floor ? 'all' : ND[id].floor;
    D.title = `Stop ${sn}: ${s.title} — TAPPA`; upd(); flyNd(id, .65);
    app.classList.toggle('exp', exp);
    app.innerHTML = DV('fb', DV('fc m0', `<div class="disc tn"${A0}>${sn}</div><div class="m0">${DV('k', `Line 1 · G.${E(s.gallery)} · F${fL(ND[id].floor)}`)}<h1>${E(s.title)}</h1></div>`) + xBt()) +
      `<p class="sm"><strong>${E(s.artist)}</strong>${s.year ? ' · ' + E(s.year) : ''} — ${E(s.area)}</p>` +
      RW((i ? Bt('', 'btn-stop-prev', 's', '← Prev', DS(i)) : Bt('', 'btn-stop-prev', 'h', '← Overview')) + (last ? Bt('b-r', 'btn-stop-finish', 'd', 'Finish ✓') : Bt('b-r', 'btn-stop-next', 's', 'Next stop →', DS(sn + 1)))) +
      (!last ? RW(Bt('b-i', 'btn-stop-navigate', 'np', `Turn-by-turn (${leg ? leg.distance_m + ' m' : ''}) →`, DN(nid))) : DV('ssec', `<h3>Final stop · Onward</h3>${DV('chips', qCh(`stop${sn}-dest`, id))}`)) +
      lBar(i) + (exp || W.innerWidth >= 900 ? `<p class="story">${E(s.story)}</p>${!last && stp.length > 1 ? `<p class="sm"><strong>Next:</strong> ${E(stp[1].text)}</p>` : ''}${gSld()}` : '');
    const ab = $('linebar-stop-' + sn), sc = ab?.parentElement?.parentElement; if (sc) sc.scrollLeft = Math.max(0, ab.offsetLeft - sc.clientWidth / 2 + ab.offsetWidth / 2);
  }

  function rNav(did) {
    D.body.classList.remove('overlay');
    const dest = ND[did], nk = `${pos}|${did}|${sf ? 1 : 0}`;
    if (navS.k !== nk) navS = { k: nk, act: null, chk: new Set() };
    const route = pos === did ? null : fr(pos, did);
    if (!route) {
      cRt = cHl = null; cTgt = pos === did ? null : did; upd(); D.title = 'Navigator — TAPPA';
      app.innerHTML = HD('Navigator', pos === did ? 'You are already here' : 'No route found') + `<p class="sm">${pos === did ? `<strong>${E(dest.name)}</strong> (F${fL(dest.floor)})` : `No ${sf ? 'step-free ' : ''}path.`}</p>` +
        RW((pos !== did && sf ? Bt('b-r', 'btn-nav-try-stairs', 'sf', 'Try stairs') : '') + Bt(pos === did ? 'b-r' : '', 'btn-nav-back-none', 'h', 'Back to 3D map'));
      return;
    }
    const steps = R.stepsFor(G, route), fls = [...new Set(route.path.map(id => ND[id]?.floor).filter(x => x !== undefined))];
    cRt = route; cTgt = did; cHl = navS.act !== null ? steps[navS.act] : null; fSel = fls.length > 1 ? 'all' : fls[0];
    D.title = `To ${dest.name} — TAPPA 3D`; upd();
    if (cHl?.edgeIndices?.length) { const mid = ND[route.path[cHl.edgeIndices[0]]]; if (mid) flyNd(mid.id, .58); }
    else { const a = n3(ND[pos], 2), b = n3(dest, 2); flyTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, fls.length > 1 ? 1.08 : .76); }
    app.classList.toggle('exp', exp);
    app.innerHTML = HD(`Route · from ${ND[pos].name} (F${fL(ND[pos].floor)})`, 'To ' + dest.name, xBt()) +
      MT(MP(route.distance_m + ' m', 'acc') + MP('~' + route.minutes + ' min') + MP(fls.length + 'F', 'sub') + (sf ? MP('Elevator', 'acc') : '')) +
      SW('switch-stepfree-nav', 'Elevator only') + gSld() +
      `<div class="km sfg">Tap step to focus · tap again to check</div><ol class="steps">${steps.map((st, idx) => { const a = navS.act === idx, c = navS.chk.has(idx), v = st.kind === 'stairs' || st.kind === 'elevator', bgL = v ? `F${fL(st.fromFloor)}→F${fL(st.toFloor)}` : st.distance_m > 0 ? `${st.distance_m} m` : '', mt = st.kind === 'corridor' ? `F${fL(st.fromFloor)}${a ? ' · Focused' : ''}` : v ? (st.kind === 'elevator' ? 'Elevator' : 'Stairs') : ''; return `<li>${B(`sc${a ? ' act' : ''}${c ? ' chk' : ''}${v ? ' v' : ''}${st.kind === 'arrive' ? ' a' : ''}`, 'nav-step-' + idx, 'ns', `<span class="si"${A0}>${c ? '✓' : (ICO[st.kind] || ICO[st.turn] || '↑')}</span>${SP('sb', SP('st', E(st.text)) + (mt ? SP('sm2 tn', E(mt)) : ''))}${bgL ? SP('sbg tn', E(bgL)) : ''}`, ` aria-pressed="${c}"${DS(idx)}`)}</li>`; }).join('')}</ol>${DV('calib', SCH)}` +
      RW(Bt('b-r', 'btn-nav-arrive', 'ar', 'Arrived — I\u2019m here', DN(did)) + Bt('', 'btn-nav-cancel', 'h', 'Close'));
  }

  function rDone() {
    D.body.classList.add('overlay'); D.title = 'Tour Complete — TAPPA';
    const full = lr(SN), chips = qCh('done-dest', pos);
    app.innerHTML = DV('ov-in', HD(`End · ${LN.name}`, 'You completed the line.') + `<p class="sm">${tot} stops routed live.</p>` +
      MT(MP(`${vis.size}/${tot} visited`, 'acc') + (full ? MP(`${full.distance_m} m · ~${full.minutes} min`) : '') + MP(FL.length + ' floors')) +
      (chips ? DV('box', DV('k', `Onward · from ${E(ND[pos].name)}`) + DV('chips', chips)) : '') +
      RW(Bt('b-r', 'btn-done-home', 'h', 'Back to 3D map') + Bt('b-s', 'btn-done-reset', 'rv', 'Reset visited')));
  }

  function rTags() {
    D.body.classList.add('overlay'); D.title = 'Test Tags — TAPPA';
    const base = L.href.split('#')[0], items = tTab === 'stops'
      ? S.map((s, i) => ({ k: 's' + (i + 1), l: `STOP ${i + 1} · G.${s.gallery}`, t: s.title, h: '#s' + (i + 1) }))
      : G.destinations.map(id => ({ k: 'pos-' + id, l: `VENUE · F${fL(ND[id].floor)}`, t: ND[id].name, h: '#pos:' + id }));
    app.innerHTML = DV('ov-in', HD('Field kit', 'Printable test tags') + '<p class="sm">QR carries NFC link.</p>' +
      `<div class="seg noprint" role="tablist"${AL('Category')}>${TB('btn-tags-stops', tTab === 'stops', 'tf', 'f', 'stops', `Line 1 (${tot})`)}${TB('btn-tags-venue', tTab === 'venue', 'tf', 'f', 'venue', `Venue (${G.destinations.length})`)}</div>` +
      DV('tgrid', items.map((it, idx) => `<article class="tag">${DV('tn2 tn', E(it.l))}${DV('tt', E(it.t))}<div class="tqr" id="qr-${idx}"></div>${DV('url', E(base + it.h))}${DV('tacts noprint', B('pb b-r', 'btn-sim-' + E(it.k), 'sm', 'Simulate', ` data-h="${E(it.h)}"`) + B('pb b-s', 'btn-copy-' + E(it.k), 'cu', 'Copy', ` data-u="${E(base + it.h)}"`))}</article>`).join('')) +
      DV('row noprint', Bt('b-r', 'btn-tags-print', 'pr', 'Print') + Bt('', 'btn-tags-back', 'h', 'Back to 3D map')));
    items.forEach((it, idx) => { const sl = $('qr-' + idx); if (!sl) return; if (typeof W.qrcode === 'function') { try { const q = W.qrcode(0, 'M'); q.addData(base + it.h); q.make(); sl.innerHTML = q.createSvgTag({ cellSize: 3, margin: 4, scalable: true }); return; } catch (_) {} } sl.innerHTML = DV('qroff', '<strong>QR Offline</strong>Link below.'); });
  }

  /* Search & Sheet */
  function findM(raw) {
    const q = raw.trim().toLowerCase(); if (!q) return [];
    const num = /^\d+$/.test(q) ? +q : null, out = [], add = o => out.push(o);
    if (num !== null) {
      const si = S.findIndex(s => +s.gallery === num);
      if (si >= 0) add({ t: `G.${num} · ${S[si].title}`, m: `Stop ${si + 1}`, a: 's', v: si + 1 });
      if (num >= 1 && num <= tot) add({ t: `Stop ${num}: ${S[num - 1].title}`, m: `G.${S[num - 1].gallery}`, a: 's', v: num });
      Z3.forEach((z, idx) => { if (z.r && num >= z.r[0] && num <= z.r[1]) add({ t: `G.${num} · ${z.n}`, m: `F${fL(z.f)}`, a: 'z', v: idx, g: num }); });
    }
    S.forEach((s, i) => { if ((s.title + s.artist + s.gallery + s.area).toLowerCase().includes(q) && !out.some(o => o.a === 's' && o.v === i + 1)) add({ t: `Stop ${i + 1}: ${s.title}`, m: `G.${s.gallery}`, a: 's', v: i + 1 }); });
    G.destinations.forEach(id => { const n = ND[id]; if (n && (n.name + n.type + id).toLowerCase().includes(q)) add({ t: n.name, m: `F${fL(n.floor)}`, a: 'n', v: id }); });
    Z3.forEach((z, idx) => { if ((z.n + z.d).toLowerCase().includes(q) && !out.some(o => o.a === 'z' && o.v === idx)) add({ t: z.n, m: `F${fL(z.f)}`, a: 'z', v: idx }); });
    return out.slice(0, 7);
  }
  const runM = m => { sRs.hidden = true; sIn.blur(); if (!m) return; if (m.a === 's') tapS(m.v); else { if (nH(L.hash)) go(''); m.a === 'n' ? selNode(m.v) : selZone(m.v, m.g); } };
  on(sIn, 'input', () => { cMs = findM(sIn.value); sRs.hidden = !cMs.length; if (cMs.length) sRs.innerHTML = cMs.map((m, i) => B('sri', 'sres-' + i, 'sr', `<span>${E(m.t)}</span>${SP('sri-m tn', E(m.m))}`, ' role="option"' + DS(i))).join(''); });
  on(sIn, 'keydown', e => { if (e.key === 'Enter') { e.preventDefault(); cMs = findM(sIn.value); cMs.length ? runM(cMs[0]) : say('No match'); } else if (e.key === 'Escape') sRs.hidden = true; });

  function rSheet() {
    const cn = ND[pos];
    sBd.innerHTML = DV('box', DV('k', `Current · F${fL(cn.floor)}`) + `<h2>${E(cn.name)}</h2>` + DV('sm', 'Updates on tap — no GPS.')) +
      SW('switch-stepfree-sheet', '3D &amp; 2D routes') +
      DV('ssec', '<h3>Nearest</h3>' + DV('snl', near(pos).slice(0, 6).map(x => B('snb', 'sheet-near-' + E(x.id), 'sn', `<span>${E(x.n.name)}</span>${SP('snm tn', `${x.r.distance_m} m · F${fL(x.n.floor)}`)}`, DN(x.id))).join(''))) +
      DV('ssec', '<h3>I\u2019m at…</h3>' + FL.map(f => {
        const sN = SN.filter(id => ND[id].floor === f), dN = G.destinations.filter(id => ND[id]?.floor === f && !sN.includes(id));
        return DV('sfg', DV('km', 'Floor ' + fL(f)) + DV('sg', sN.map(id => B(`pb slb${id === pos ? ' cur' : ''}`, 'sheet-loc-' + E(id), 'ps', `Stop ${SI[id] + 1} · G.${E(S[SI[id]].gallery)}`, DN(id))).concat(dN.map(id => B(`pb slb${id === pos ? ' cur' : ''}`, 'sheet-loc-' + E(id), 'ps', E(ND[id].name), DN(id)))).join('')));
      }).join(''));
  }
  const oSh = tr => { lTr = tr || D.activeElement; sOp = true; rSheet(); bg.forEach(x => { if (x) x.inert = true; }); bd.hidden = sh.hidden = false; wf.setAttribute('aria-expanded', 'true'); cBt.focus(); };
  const cSh = nf => { if (!sOp) return; sOp = false; bg.forEach(x => { if (x) x.inert = false; }); bd.hidden = sh.hidden = true; wf.setAttribute('aria-expanded', 'false'); if (!nf && lTr?.focus) lTr.focus(); };
  const cTxt = u => navigator.clipboard?.writeText ? navigator.clipboard.writeText(u).then(() => true, () => false) : Promise.resolve(false);

  /* Router & Events */
  function render(o) {
    const h = nH(L.hash);
    if (h === '#app' && app.innerHTML) return app.focus();
    if (o?.ev && h === lH) return;
    lH = h; sRs.hidden = true;
    const inP = o?.top === false, fid = inP ? D.activeElement?.id : null;
    const ms = h.match(/^#s(\d+)$/), mm = h.match(/^#map(all|[Gg]|\d+)?$/i), mn = h.match(/^#nav:([A-Za-z0-9-]+)$/), mp = h.match(/^#pos:([A-Za-z0-9-]+)$/);
    const mf = mm ? (!mm[1] || mm[1].toLowerCase() === 'all' ? 'all' : mm[1].toUpperCase() === 'G' ? 0 : +mm[1]) : null;
    if (h === '#tags') { uHUD(); rTags(); }
    else if (h === '#done') { uHUD(); rDone(); }
    else if (mn && ND[mn[1]]) rNav(mn[1]);
    else if (ms && +ms[1] >= 1 && +ms[1] <= tot) { const n = +ms[1]; pos = SN[n - 1]; mkV(n); exp = false; rStop(n - 1); }
    else if (mp && ND[mp[1]]) { pos = mp[1]; if (SI[pos] !== undefined) mkV(SI[pos] + 1); clrS(); cRt = cTgt = cHl = null; fSel = ND[pos].floor; upd(); rDock(); flyNd(pos, .7); say(`Position: ${ND[pos].name}`); }
    else if (mf === 'all' || (mf !== null && FL.includes(mf))) { fSel = mf; clrS(); exp = false; upd(); rDock(); flyDef(fSel); }
    else { fSel = 'all'; cRt = cTgt = cHl = null; exp = false; upd(); rDock(); flyDef('all'); }
    if (fid) $(fid)?.focus({ preventScroll: true });
    if (!inP) app.scrollTop = 0;
  }

  const ACT = M({
    s: el => tapS(+el.dataset.s), h: () => { clrS(); go(''); },
    fl: el => { const v = el.dataset.f; fSel = v === 'all' ? 'all' : +v; if (selZ !== null && fSel !== 'all' && Z3[selZ].f !== fSel) clrS(); go(fSel === 'all' ? '#mapAll' : '#map' + fL(fSel)); },
    rc: () => { const n = ND[pos]; if (n) { if (fSel !== 'all' && fSel !== n.floor) { fSel = n.floor; upd(); } flyNd(pos, .65); } },
    vm: () => { if (!h3d) return; m2d = !m2d; uHUD(); r2D(); if (!m2d) { rs3D(); sync3D(); } },
    t: () => go('#tags'), d: () => go('#done'), sf: () => setSF(!sf),
    ex: () => { exp = !exp; app.classList.toggle('exp', exp); const h = nH(L.hash), b = $('btn-dock-toggle'); if (b) b.textContent = exp ? '⌄' : '⌃'; if (h.startsWith('#s')) rStop(+h.slice(2) - 1); else if (!h || h.startsWith('#map') || h.startsWith('#pos:')) rDock(); },
    cs: () => { clrS(); cTgt = null; sync3D(); r2D(); rDock(); },
    sn2: el => selNode(el.dataset.n), sr: el => runM(cMs[+el.dataset.s]),
    np: el => { if (ND[el.dataset.n]) go('#nav:' + el.dataset.n); }, p: el => setP(el.dataset.n, true),
    ar: el => { const id = el.dataset.n; if (ND[id]) { pos = id; if (SI[id] !== undefined) mkV(SI[id] + 1); uHUD(); say('Arrived: ' + ND[id].name); } go(''); },
    ns: el => { const i = +el.dataset.s; if (navS.act === i) navS.chk.has(i) ? navS.chk.delete(i) : navS.chk.add(i); else navS.act = i; render({ top: false }); },
    sh: el => oSh(el),
    ps: el => { const id = el.dataset.n; if (!ND[id]) return cSh(); if (SI[id] !== undefined) { cSh(true); return go('#s' + (SI[id] + 1)); } const h = nH(L.hash); if (h.startsWith('#s') || h.startsWith('#pos:')) { cSh(true); return go('#pos:' + id); } cSh(); setP(id, true); flyNd(id, .68); },
    sn: el => { cSh(true); if (ND[el.dataset.n]) go('#nav:' + el.dataset.n); },
    tf: el => { tTab = el.dataset.f || 'stops'; render({ top: false }); }, sm: el => go(el.dataset.h),
    cu: el => { cTxt(el.dataset.u).then(ok => { el.textContent = ok ? 'Copied ✓' : 'Failed'; setTimeout(() => { el.textContent = 'Copy URL'; }, 1400); }); },
    pr: () => W.print(), rv: () => { vis = new Set(); svV(); say('Cleared'); render({ top: false }); }
  });

  const run = t => { const el = t.closest('[data-a]'); if (el && ACT[el.dataset.a]) ACT[el.dataset.a](el); };
  on(D, 'click', e => {
    if (e.target.closest('#skip-to-main')) { e.preventDefault(); cSh(); return app.focus(); }
    if (e.target.closest('#brand-home')) { e.preventDefault(); cSh(true); clrS(); return go(''); }
    if (e.target.closest('#btn-wayfinder')) return sOp ? cSh() : oSh(wf);
    if (e.target.closest('#btn-sheet-close') || e.target === bd) return cSh();
    if (!e.target.closest('.sbox')) sRs.hidden = true;
    run(e.target);
  });
  on(D, 'input', e => { if (e.target?.id === 'slider-gap') { gap = +e.target.value; const gv = $('gap-val'); if (gv) gv.textContent = gap; sync3D(); } });
  on(D, 'keydown', e => {
    if (e.key === 'Escape' && sOp) { e.preventDefault(); return cSh(); }
    if (e.key === 'Tab' && sOp) { const fs = [...sh.querySelectorAll('button,[href],[tabindex]:not([tabindex="-1"])')].filter(x => x.offsetParent !== null); if (fs.length) { const a = fs[0], z = fs[fs.length - 1]; if (e.shiftKey && (D.activeElement === a || !sh.contains(D.activeElement))) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && (D.activeElement === z || !sh.contains(D.activeElement))) { e.preventDefault(); a.focus(); } } return; }
    if ((e.key === 'Enter' || e.key === ' ') && e.target?.getAttribute?.('role') === 'button') { e.preventDefault(); run(e.target); }
  });
  on(W, 'hashchange', () => { cSh(true); render({ top: true, ev: true }); });
  on(W, 'popstate', () => { cSh(true); render({ top: true, ev: true }); });

  h3d = init3D(); if (!h3d) m2d = true;
  render({ top: false, init: true });
})();
