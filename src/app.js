(() => {
  'use strict';
  const D = document, W = window, L = location, R = W.TappaRouter, G = GRAPH, S = STOPS;
  const $ = id => D.getElementById(id), M = o => Object.assign(Object.create(null), o || {});
  const app = $('app'), thm = $('thumbbar-slot'), foot = $('site-footer'), live = $('live-status');
  const wf = $('btn-wayfinder'), pNm = $('header-pos-name'), pMt = $('header-pos-meta');
  const bd = $('wayfinder-backdrop'), sh = $('wayfinder-sheet'), sBd = $('sheet-body'), cBt = $('btn-sheet-close');
  const bg = [D.querySelector('header'), app, thm, foot];

  const ND = M(), SI = M();
  G.nodes.forEach(n => { ND[n.id] = n; });
  const FL = [...new Set(G.nodes.map(n => n.floor))].sort((a, b) => a - b);
  const LN = G.lines[Object.keys(G.lines)[0]], SN = LN.stops, tot = S.length;
  SN.forEach((id, i) => { SI[id] = i; });

  const ZN = G.zones || {
    1: [[16,52,128,116,'American Art 1650–1850 · G. 100–108'],[152,52,104,116,'Modern & Contemporary · G. 150s'],[262,52,52,116,'Great Stair Hall'],[322,52,62,116,'East Entrance'],[16,174,368,46,'Asian · African Art · Prints, Drawings & Photographs']],
    2: [[16,52,110,116,'Modern & Contemporary · G. 270–288'],[134,52,120,116,'European Art 1850–1900 · G. 250–268'],[262,52,52,116,'Great Stair Hall'],[322,52,62,116,'American Art 1850–1950 · G. 200–224'],[16,174,368,46,'Dorrance Galleries — Special Exhibitions']],
    3: [[16,52,110,116,'Asian Art · G. 330–344'],[134,52,120,116,'European Art 1500–1850 · G. 350–377'],[262,52,52,116,'Great Stair Hall Balcony'],[322,52,62,116,'European Art 1100–1500 · G. 300–328'],[16,174,368,46,'Arms & Armor · G. 345–349 · American Period Rooms']]
  };

  const gLS = k => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const sLS = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };
  const ldV = () => { try { const a = JSON.parse(gLS('tappa_visited') || '[]'); return new Set(Array.isArray(a) ? a.filter(n => Number.isInteger(n) && n >= 1 && n <= tot) : []); } catch (_) { return new Set(); } };
  const svV = () => sLS('tappa_visited', JSON.stringify([...vis].sort((a, b) => a - b)));

  let pos = ND['ENT-E'] ? 'ENT-E' : G.nodes[0].id, sf = gLS('tappa_stepFree') === '1', vis = ldV();
  let sel = null, tTab = 'stops', sOp = false, lTr = null, lH = null, an = true;
  let navS = { k: '', act: null, chk: new Set() };

  const E = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const nH = h => (!h || h === '#') ? '' : (h[0] === '#' ? h : '#' + h);
  const AH = ' aria-hidden="true"', AL = s => ` aria-label="${E(s)}"`, SCH = 'Schematic map, not to scale';
  const DN = id => ` data-n="${E(id)}"`, DS = n => ` data-s="${n}"`;
  const sv16 = h => `<svg width="16" height="16" viewBox="0 0 16 16"${AH}>${h}</svg>`;
  const ico = (d, sw) => sv16(`<path d="${d}" fill="none" stroke="currentColor" stroke-width="${sw || 2}" stroke-linecap="round" stroke-linejoin="round"/>`);
  const B = (c, id, a, t, ex) => `<button type="button" class="${c}" id="${id}" data-a="${a}"${ex || ''}>${t}</button>`;
  const Bt = (v, id, a, t, ex) => B('pb btn' + (v ? ' ' + v : ''), id, a, t, ex);
  const TB = (id, on, a, k, v, t) => `<button type="button" role="tab" aria-selected="${on}" class="pb tn${on ? ' on' : ''}" id="${id}" data-a="${a}" data-${k}="${v}">${t}</button>`;
  const DV = (c, h) => `<div class="${c}">${h}</div>`;
  const SP = (c, h) => `<span class="${c}">${h}</span>`;
  const SC = (l, h, c) => `<section${c ? ` class="${c}"` : ''}${AL(l)}>${h}</section>`;
  const MP = (t, c) => SP('mp tn' + (c ? ' ' + c : ''), t);
  const vw = h => an ? DV('ve', h) : h;
  const fr = (a, b) => R.findRoute(G, a, b, { stepFree: sf });
  const lr = s => R.lineRoute(G, s, { stepFree: sf });
  const V = (t, w, tb) => { D.title = t; D.body.classList.toggle('wide', !!w); D.body.classList.toggle('has-tb', !!tb); if (!tb) thm.innerHTML = ''; };
  const say = m => { live.textContent = ''; setTimeout(() => { live.textContent = m; }, 20); };
  const mkV = n => { if (n >= 1 && n <= tot && !vis.has(n)) { vis.add(n); svV(); } };

  function updH() {
    const n = ND[pos];
    pNm.textContent = n ? n.name : pos;
    pMt.textContent = `F${n ? n.floor : '?'}${sf ? ' · SF' : ''}`;
    wf.setAttribute('aria-label', `Current location: ${n ? n.name + ', Floor ' + n.floor : pos}${sf ? ', Step-free on' : ''}. Open wayfinder`);
  }

  function rFoot() {
    const m = G.meta || {};
    const cal = m.calibrated ? 'Routes computed live over the calibrated graph.' : 'Routes computed live over data/museum_graph.json; geometry & distances are schematic estimates — to be calibrated on site.';
    foot.innerHTML = `<strong>TAPPA pilot</strong> — ${E(m.venue || 'Museum')}${m.address ? ` (${E(m.address)})` : ''}. Demonstration only, not affiliated with the museum. ${E(cal)} No GPS, no accounts — TAPPA knows where you are only when you tap. Museum hours: Thu–Mon 10:00–17:00, Fri until 20:45 · Adults $30.`;
  }

  function go(h) {
    const t = nH(h);
    if (nH(L.hash) === t) { render({ top: true }); return; }
    if (!t) {
      if (history.pushState) { try { history.pushState(null, '', L.pathname + L.search); render({ top: true }); return; } catch (_) {} }
      L.hash = '';
      return;
    }
    L.hash = t;
  }

  const tapS = n => { if (n >= 1 && n <= tot) { pos = SN[n - 1]; mkV(n); sel = null; go('#s' + n); } };
  const setP = (id, rr) => { if (!ND[id]) return; pos = id; if (SI[id] !== undefined) mkV(SI[id] + 1); sel = null; updH(); say(`Position updated to ${ND[id].name}, Floor ${ND[id].floor}`); if (rr) render({ top: false }); };
  const setSF = v => {
    sf = !!v; sLS('tappa_stepFree', sf ? '1' : '0'); updH(); say('Step-free ' + (sf ? 'enabled' : 'disabled'));
    if (sOp) { const sid = D.activeElement?.id; rSheet(); if (sid) $(sid)?.focus({ preventScroll: true }); }
    render({ top: false });
  };

  function segF(path, f) {
    const segs = []; let cur = [];
    path.forEach(id => { const n = ND[id]; if (n && n.floor === f) cur.push([n.x, n.y]); else if (cur.length) { segs.push(cur); cur = []; } });
    if (cur.length) segs.push(cur);
    return segs.filter(s => s.length > 1);
  }

  function actF(path) {
    if (!path?.length) return [];
    const seen = [], f0 = ND[path[0]]?.floor, f1 = ND[path[path.length - 1]]?.floor;
    path.forEach(id => { const n = ND[id]; if (n && !seen.includes(n.floor) && (segF(path, n.floor).length || n.floor === f0 || n.floor === f1)) seen.push(n.floor); });
    return seen;
  }

  function wLbl(lbl, w) {
    const nw = w <= 68, mx = Math.max(6, Math.floor((w - 12) / (nw ? 4.65 : 4.95))), ls = [];
    let cur = '';
    lbl.split(/\s+/).filter(Boolean).forEach(tk => {
      if (tk === '·' && !cur) return;
      const ps = [];
      if (tk.length > mx) { let r = tk; while (r.length > mx) { const d = r.indexOf('–'), c = d > 0 && d < mx ? d + 1 : mx - 1; ps.push(r.slice(0, c)); r = r.slice(c); } if (r) ps.push(r); }
      else ps.push(tk);
      ps.forEach(p => { const c = cur ? cur + ' ' + p : p; if (c.length <= mx) cur = c; else { if (cur) ls.push(cur.replace(/\s*·$/, '')); cur = p === '·' ? '' : p; } });
    });
    if (cur) ls.push(cur.replace(/\s*·$/, ''));
    return { ls: ls.slice(0, 5), nw };
  }

  const GL = M({ 'ENT-E': 'E', WEST: 'W', MOD1: 'M', ASIA1: 'A', DORR2: 'D', PERIOD3: 'P' });
  const pGl = n => GL[n.id] || (n.type === 'cafe' ? 'C' : n.type === 'store' ? 'S' : n.type === 'poi' ? 'WC' : '•');
  const RX = (c, x, y, w, h, r) => `<rect class="${c}" x="${x}" y="${y}" width="${w}" height="${h}"${r ? ` rx="${r}"` : ''}/>`;
  const TX = (c, x, y, t) => `<text class="${c}" x="${x}" y="${y}">${t}</text>`;
  const CI = (c, x, y, r, ex) => `<circle${c ? ` class="${c}"` : ''} cx="${x}" cy="${y}" r="${r}"${ex || ''}/>`;
  const PL = (c, p, ex) => `<polyline class="${c}"${ex || ''} points="${p}"/>`;
  const PG = (c, id, ar, ex, x, y, h) => `<g class="${c}" id="${id}" tabindex="0" role="button"${AL(ar)}${ex}>${CI('hit', x, y, 30, ' fill="transparent"')}${h}</g>`;
  const hit = (a, b) => a[0] < b[0] + b[2] && a[0] + a[2] > b[0] && a[1] < b[1] + b[3] && a[1] + a[3] > b[1];

  function pBox(c, pw, obs) {
    const hw = pw / 2, cx = Math.max(hw + 4, Math.min(396 - hw, c.x));
    const cs = [[cx, c.y > 102 ? c.y - 23 : c.y + 13], [Math.min(396 - hw, c.x + 12 + hw), c.y - 6], [cx, c.y + 13], [cx, c.y - 23]];
    return cs.find(([tx, ty]) => !obs.some(o => hit([tx - hw, ty, pw, 12], o))) || cs[0];
  }

  function svgMap(f, o) {
    o = o || {};
    const path = o.path || null, uid = o.uid || ('f' + f), obs = [];
    const zs = (ZN[f] || []).map(z => Array.isArray(z) ? { x: z[0], y: z[1], w: z[2], h: z[3], l: z[4] } : { x: z.x, y: z.y, w: z.w, h: z.h, l: z.label });
    let s = `<svg class="floorplan" viewBox="0 0 400 230" role="img"${AL(`Floor ${f} schematic map`)}><defs>` +
      zs.map((z, i) => `<clipPath id="cl-${uid}-${i}"><rect x="${z.x + 2}" y="${z.y + 2}" width="${z.w - 4}" height="${z.h - 4}" rx="3"/></clipPath>`).join('') +
      `</defs>${RX('p-bar', 0, 0, 400, 44)}<line class="p-rule" y1="44" x2="400" y2="44"/>${RX('p-bg', 14, 12, 66, 20, 10)}${TX('p-bt', 47, 25.2, 'FLOOR ' + f)}` +
      `${TX('p-md' + (sf ? ' sf' : ''), 200, 25, sf ? 'STEP-FREE · ELEVATOR' : 'SCHEMATIC · NOT TO SCALE')}${TX('p-cp', 386, 25, 'W ← · → E')}`;

    zs.forEach((z, i) => {
      const w = wLbl(z.l, z.w), lh = w.nw ? 7.6 : 8.8;
      const by = (z.y >= 170 || (f > 1 && z.x >= 260)) ? z.y + z.h - 5 - (w.ls.length - 1) * lh : z.y + (w.nw ? 9.5 : 11);
      obs.push([z.x + 4, by - 7.5, z.w - 8, w.ls.length * lh + 2]);
      s += `${RX('zone', z.x, z.y, z.w, z.h, 4)}<g clip-path="url(#cl-${uid}-${i})">${w.ls.map((ln, j) => TX('zonelabel' + (w.nw ? ' nw' : ''), z.x + 6, by + j * lh, E(ln))).join('')}</g>`;
    });

    if (path) segF(path, f).forEach(sg => { s += PL('routeline' + (an ? ' rl-a' : ''), sg.map(p => p[0] + ',' + p[1]).join(' '), ' pathLength="1"'); });
    if (o.hl?.edgeIndices?.length && o.route) {
      o.hl.edgeIndices.forEach(ei => {
        const a = ND[o.route.path[ei]], b = ND[o.route.path[ei + 1]];
        if (a && b && a.floor === f && b.floor === f) { const p = `${a.x},${a.y} ${b.x},${b.y}`; s += PL('rl-bg', p) + PL('rl-hl', p); }
      });
    }

    const gsh = G.nodes.find(n => n.floor === f && n.type === 'hall');
    if (gsh) { obs.push([gsh.x - 19, gsh.y - 9.5, 38, 19]); s += `<g data-core="stairs"${AL('Stairs — ' + gsh.name)}>${RX('stm' + (sf ? ' dim' : ''), gsh.x - 18, gsh.y - 8.5, 36, 17, 3)}${TX('cl', gsh.x, gsh.y + 2.6, 'STAIRS')}</g>`; }
    const elv = G.nodes.find(n => n.floor === f && n.type === 'elevator');
    if (elv) {
      const a = sf || path?.includes(elv.id);
      obs.push([elv.x - 17, elv.y - 9, 34, 18]);
      s += `<g data-core="elevator"${AL(elv.name)}>${RX('elm' + (a ? ' act' : ''), elv.x - 16, elv.y - 8, 32, 16, 3)}${TX('cl' + (a ? '' : ' dk'), elv.x, elv.y + 2.6, 'ELEV')}</g>`;
    }

    G.destinations.forEach(id => {
      const n = ND[id];
      if (!n || n.floor !== f || SI[id] !== undefined || o.cur === id || o.tgt === id) return;
      s += PG(`poi-pin${o.sel === id ? ' sel' : ''}`, `pin-${uid}-${E(id)}`, `${n.name} (Floor ${f})`, ` data-a="${o.poiSel ? 'sp' : 'np'}"${DN(id)}`, n.x, n.y,
        RX('pf', n.x - 7.5, n.y - 7.5, 15, 15, 3.5) + TX('pg', n.x, n.y + 2.5, E(pGl(n))));
    });

    SN.forEach((id, i) => {
      const n = ND[id]; if (!n || n.floor !== f) return;
      const c = o.cur === id, t = o.tgt === id;
      obs.push([n.x - 12.5, n.y - 12.5, 25, 25]);
      if (c) s += CI('pulse', n.x, n.y, 11);
      s += PG(`pin${c ? ' cur' : ''}${t ? ' target' : ''}${vis.has(i + 1) ? ' vis' : ''}`, `pin-${uid}-${E(id)}`,
        `Stop ${i + 1}: ${S[i].title}, Gallery ${S[i].gallery}${c ? ' (You are here)' : ''}${t ? ' (Destination)' : ''}`,
        ` data-a="s"${DS(i + 1)}`, n.x, n.y, `${CI('face', n.x, n.y, 11.5)}<text x="${n.x}" y="${n.y + 3.8}">${i + 1}</text>`);
    });

    if (o.cur && SI[o.cur] === undefined && ND[o.cur]?.floor === f) {
      const c = ND[o.cur], [tx, ty] = pBox(c, 30, obs);
      obs.push([tx - 15, ty, 30, 12]);
      s += CI('pulse', c.x, c.y, 10) + PG('poi-pin is-you', `pin-${uid}-you-${E(c.id)}`, 'You are here: ' + c.name, ' data-a="sh"', c.x, c.y,
        CI('', c.x, c.y, 8.5, ' fill="#c8102e" stroke="#fff" stroke-width="2.2"') + RX('y-bg', tx - 15, ty, 30, 12, 6) + TX('y-t', tx, ty + 8.5, 'YOU'));
    }

    if (o.tgt && SI[o.tgt] === undefined && o.tgt !== o.cur && ND[o.tgt]?.floor === f) {
      const t = ND[o.tgt], [tx, ty] = pBox(t, 40, obs);
      s += PG('poi-pin is-target', `pin-${uid}-target-${E(t.id)}`, 'Destination: ' + t.name, ` data-a="np"${DN(t.id)}`, t.x, t.y,
        CI('t-o', t.x, t.y, 10) + CI('t-i', t.x, t.y, 4.5) + RX('p-bg', tx - 20, ty, 40, 12, 6) + TX('y-t', tx, ty + 8.5, 'TARGET'));
    }
    return s + '</svg>';
  }

  const sfSw = (id, sub) => DV('surf sw fb', `<div>${SP('sw-t', 'Step-free route')}${SP('sw-s', E(sub || 'Elevator only'))}</div>` +
    `<button type="button" role="switch" aria-checked="${sf}" class="pb sw-btn" id="${id}" data-a="sf"><span class="sw-tr"${AH}><span class="sw-kn"></span></span><span>${sf ? 'ON' : 'OFF'}</span></button>`);
  const cNote = t => DV('surf calib', sv16('<circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 7v4M8 4.6v.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>') + `<span>${E(t)}</span>`);

  const SI_P = M({ arrive:'M3.5 8.5l3 3 6-6.5', stairs:'M2.5 12.5h3v-3h3v-3h3v-3h2', elevator:'M5 6.5L8 3.5l3 3M5 9.5L8 12.5l3-3', left:'M11 13V7H4.5M7 4.5L4.5 7 7 9.5', right:'M5 13V7h6.5M9 4.5L11.5 7 9 9.5', 'bear-left':'M10.5 13V8.5L5 3.5M5 7.5v-4h4', 'bear-right':'M5.5 13V8.5L11 3.5M11 7.5v-4H7', back:'M11 12.5V6.5a3 3 0 0 0-6 0v4.5M3 8.5l2 2.5 2-2.5' });
  const sIco = st => st.kind === 'start' ? sv16('<circle cx="8" cy="8" r="4.5" fill="currentColor"/>') : ico(SI_P[st.kind] || SI_P[st.turn] || 'M8 13V3.5M4.5 7L8 3.5 11.5 7', st.kind === 'arrive' ? 2.2 : 2);

  const near = (o, ids) => (ids || G.destinations).filter(id => ND[id] && id !== o).map(id => ({ id, n: ND[id], r: fr(o, id) })).filter(x => x.r).sort((a, b) => a.r.distance_m - b.r.distance_m);
  const dChip = (p, id, o) => { const n = ND[id], h = id === o, rt = h ? null : fr(o, id); return B(`pb chip${h ? ' here' : ''}`, `${p}-${E(id)}`, 'np', `<span>${E(n.name)}</span>${SP('cd tn', E(h ? 'Here' : rt ? `${rt.distance_m} m · F${n.floor}` : `F${n.floor}`))}`, DN(id)); };
  const qChips = (p, o) => ['entrance', 'cafe', 'store'].map(t => near(o, G.destinations.filter(id => ND[id]?.type === t))[0]).filter(Boolean).map(x => dChip(p, x.id, o)).join('');

  function xfer(steps, pf, f, id) {
    const v = steps.find(s => (s.kind === 'stairs' || s.kind === 'elevator') && s.fromFloor === pf && s.toFloor === f);
    const l = v ? `${v.kind === 'elevator' ? 'Elevator' : 'Stairs'} · Floor ${v.fromFloor} → Floor ${v.toFloor}${v.floorsPassed > 1 ? ` (${v.floorsPassed} floors)` : ''}` : `Floor ${pf} → Floor ${f}`;
    return `<div class="xfer tn"${id ? ` id="${id}"` : ''}${AL(l)}>↕ ${E(l)}</div>`;
  }

  function lBar(cur) {
    const rem = cur < tot - 1 ? lr(SN.slice(cur)) : null;
    const rt = rem ? `${tot - 1 - cur} stop${tot - 1 - cur > 1 ? 's' : ''} left · ${rem.distance_m} m · ~${rem.minutes} min` : `Final stop · ${vis.size}/${tot} visited`;
    let bs = '';
    for (let i = 0; i < tot; i++) {
      const sn = i + 1, c = i === cur, v = vis.has(sn);
      const l = i > 0 && vis.has(sn - 1) && v, r = i < tot - 1 && v && vis.has(sn + 1);
      bs += `<button type="button" class="stn${c ? ' cur' : v ? ' done' : ''}${l ? ' l' : ''}${r ? ' r' : ''}" id="linebar-stop-${sn}"${c ? ' aria-current="step"' : ''}${AL(`Stop ${sn}: ${S[i].title}${c ? ' (current)' : v ? ' (visited)' : ''}`)} data-a="s"${DS(sn)}><span class="sd"${AH}></span><span class="sn tn"${AH}>${sn}</span></button>`;
    }
    return SC('Line 1 progress', DV('fb lb-m tn', `<span><strong>Stop ${cur + 1}</strong> of ${tot}</span><span>${E(rt)}</span>`) + `<nav class="lb-sc"${AL('Line 1 stations')}>${DV('linebar', bs)}</nav>`, 'surf lb-sec');
  }

  function rHome() {
    const vn = (G.meta?.venue || 'Museum').split(' — ')[0], lp = (LN.name || 'Line 1').split(' — '), h1 = lp[1] ? `The ${lp[1]} Line` : LN.name;
    V(`TAPPA — ${G.meta?.venue || 'Museum'} · ${LN.name}`);
    const full = lr(SN);
    const list = S.map((s, i) => {
      const sn = i + 1, id = SN[i], n = ND[id], cur = pos === id;
      let b = cur ? 'You are here' : '';
      if (!b && !i) { const fp = fr(pos, id); b = fp ? `${fp.distance_m} m away` : 'Start'; }
      else if (!b) { const leg = fr(SN[i - 1], id); if (leg) b = `+${leg.distance_m} m${leg.edges.some(e => e.via === 'elevator') ? ' · Elev' : leg.edges.some(e => e.via === 'stairs') ? ' · Stairs' : ''}`; }
      return `<li>${B(`sr${cur ? ' cur' : ''}${vis.has(sn) ? ' vis' : ''}`, 'home-stop-' + sn, 's', SP('fb w100', SP('sr-n tn', `STOP ${sn} · GALLERY ${E(s.gallery)} · F${n.floor}`) + (b ? SP('sr-l tn', E(b)) : '')) + SP('sr-t', E(s.title)) + SP('sr-g', E(s.artist) + (s.year ? ' · ' + E(s.year) : '') + ' — ' + E(s.area)), DS(sn))}</li>`;
    }).join('');
    const grps = [['Dining & Essentials', id => ['cafe', 'store', 'poi'].includes(ND[id].type)], ['Galleries & Exhibitions', id => ND[id].type === 'area'], ['Entrances & Exits', id => ND[id].type === 'entrance']];
    const dest = grps.map(([l, fn]) => { const ids = G.destinations.filter(id => ND[id] && fn(id)); return ids.length ? DV('dg', `<h3>${E(l)}</h3>${DV('chips', ids.map(id => dChip('home-dest', id, pos)).join(''))}`) : ''; }).join('');

    app.innerHTML = vw(
      DV('surf pilot', '<strong>Pilot</strong>Tap any stop or place to simulate an NFC/QR scan — routes recompute live from your last tap.<span>Knows where you are only when you tap. No GPS, no accounts.</span>') +
      DV('k', `${E(vn)} · ${E(lp[0])}`) + `<h1>${E(h1)}</h1>` +
      '<p class="lead">Ten must-see works, one metro line — plus live routing anywhere in the building.</p>' +
      DV('meta', MP(tot + ' stops') + MP(FL.length + ' floors') + (full ? MP(`${full.distance_m} m · ~${full.minutes} min`) : '') + MP('No app') + (vis.size ? MP(`${vis.size}/${tot} visited`, 'acc') : '')) +
      DV('row', Bt('b-r', 'btn-start-tour', 's', 'Start the tour', DS(1)) + Bt('', 'btn-home-map', 'm', 'Map &amp; route')) +
      DV('fb sh', `<h2 id="h-stops">${E(LN.name)}</h2>${SP('km', tot + ' stations')}`) + `<ul class="sl" aria-labelledby="h-stops">${list}</ul>` +
      DV('fb sh', `<h2 id="h-any">Go anywhere</h2>${SP('km', 'from ' + E(ND[pos].name))}`) + dest +
      DV('row mt16', Bt('b-s', 'btn-home-tags', 't', 'Print test tags (QR / NFC)')));
  }

  function rStop(i) {
    const s = S[i], sn = i + 1, id = SN[i], last = i === tot - 1;
    V(`Stop ${sn}: ${s.title} — TAPPA`, false, true);
    let rSec = '';
    if (!last) {
      const nid = SN[i + 1], leg = fr(id, nid), stp = leg ? R.stepsFor(G, leg) : [], fl = leg ? actF(leg.path) : [ND[id].floor];
      const maps = fl.map((f, x) => (x ? xfer(stp, fl[x - 1], f) : '') + DV('fbl', svgMap(f, { uid: `s${sn}-f${f}`, path: leg?.path, cur: id, tgt: nid }))).join('');
      rSec = SC('Route to next stop', DV('k mb8', `You are here · Route to Stop ${sn + 1}`) +
        (fl.length > 1 ? sfSw('switch-stepfree-stop', 'Switch between stairs and elevator') : '') + maps +
        (leg ? DV('legend', SP('fc', SP('ll', '') + `Computed: <strong>${leg.distance_m} m · ~${leg.minutes} min</strong>${sf ? ' (step-free)' : ''}`) + `<span>${SCH}</span>`) : ''), 'mapwrap') +
        SC('Next stop', DV('fb mb8', DV('k', `Next stop · Gallery ${E(S[i + 1].gallery)}`) + (leg ? MP(`${leg.distance_m} m · ~${leg.minutes} min`, 'sub') : '')) +
          `<h2>${E(S[i + 1].title)}</h2>${stp.length > 1 ? `<p class="csub">${E(stp[1].text)}</p>` : ''}` +
          DV('row', Bt('b-i', 'btn-stop-navigate', 'np', `Turn-by-turn to stop ${sn + 1} →`, DN(nid))), 'box');
    } else {
      const full = lr(SN), nf = ND[id].floor;
      rSec = SC(`You are here on Floor ${nf}`, DV('k mb8', `You are here · Floor ${nf}`) + svgMap(nf, { uid: `s${sn}-f${nf}`, cur: id }) +
        DV('legend', SP('fc', SP('ld', '') + `Stop ${sn} — Gallery ${E(s.gallery)}`) + `<span>${SCH}</span>`), 'mapwrap') +
        SC('End of the line', DV('k', `End of the line · Stop ${sn} of ${tot}`) + '<h2>Final stop on Line 1</h2>' +
          `<p>End of the Highlights Line${full ? ` — ${full.distance_m} m across ${FL.length} floors` : ''} (${vis.size}/${tot} visited). Route to an exit, café, or store:</p>` +
          DV('chips', qChips(`stop${sn}-dest`, id)) + DV('row', Bt('b-r', 'btn-stop-finish', 'd', 'Finish ✓')), 'box');
    }

    app.innerHTML = vw(`<article class="box placard"><div class="fc mb8" style="gap:12px"><div class="disc tn"${AH}>${sn}</div>` +
      `<div>${DV('k', `Line 1 · Gallery ${E(s.gallery)}`)}${DV('sfl', E(s.floor_label))}</div></div>` +
      `<h1>${E(s.title)}</h1>${DV('art', E(s.artist) + (s.year ? ' · ' + E(s.year) : ''))}${DV('meta', MP(E(s.area), 'sub'))}<p class="story">${E(s.story)}</p></article>` +
      rSec + lBar(i) + DV('row', Bt('', 'btn-stop-fullmap', 'm', 'Full map', ` data-f="${ND[id].floor}"`) + Bt('b-s', 'btn-stop-allstops', 'h', 'All stops')));

    thm.innerHTML = `<nav class="thumbbar"${AL('Stop navigation')}>${DV('tb-in',
      (i ? Bt('', 'btn-stop-prev', 's', '← Previous', DS(i)) : Bt('', 'btn-stop-prev', 'h', '← All stops')) +
      (last ? Bt('b-r', 'btn-stop-next', 'd', 'Finish ✓') : Bt('b-r', 'btn-stop-next', 's', 'I\u2019m at the next stop →', DS(sn + 1))))}</nav>`;

    const ab = $('linebar-stop-' + sn), sc = ab?.parentElement?.parentElement;
    if (sc) sc.scrollLeft = Math.max(0, ab.offsetLeft - sc.clientWidth / 2 + ab.offsetWidth / 2);
  }

  function rNav(did) {
    const dest = ND[did], nk = `${pos}|${did}|${sf ? 1 : 0}`;
    if (navS.k !== nk) navS = { k: nk, act: null, chk: new Set() };
    if (pos === did) {
      V(`Navigate to ${dest.name} — TAPPA`);
      app.innerHTML = vw(DV('k', 'Navigator') + '<h1>You are already here</h1>' +
        `<p class="lead"><strong>${E(dest.name)}</strong> (Floor ${dest.floor}) is your last tapped position.</p>` +
        DV('row', Bt('b-r', 'btn-nav-back-here', 'h', 'Back to the line') + Bt('', 'btn-nav-reloc-here', 'sh', 'Choose another place')));
      return;
    }
    const route = fr(pos, did);
    if (!route) {
      V('No Route — TAPPA');
      app.innerHTML = vw(DV('k', 'Navigator') + '<h1>No route found</h1>' +
        `<p class="lead">No walkable ${sf ? 'step-free ' : ''}path from ${E(ND[pos].name)} to ${E(dest.name)}.</p>` +
        DV('row', (sf ? Bt('b-r', 'btn-nav-try-stairs', 'sf', 'Try route with stairs') : '') + Bt('', 'btn-nav-back-none', 'h', 'Back to the line')));
      return;
    }
    V(`Navigate to ${dest.name} — TAPPA`, true);
    const steps = R.stepsFor(G, route), fl = actF(route.path), hl = navS.act !== null ? steps[navS.act] : null;
    const maps = fl.map((f, x) => (x ? xfer(steps, fl[x - 1], f, 'nav-transfer-' + x) : '') + DV('fbl', svgMap(f, { uid: `nav-f${f}`, path: route.path, route, cur: pos, tgt: did, hl }))).join('');
    const list = steps.map((st, idx) => {
      const a = navS.act === idx, c = navS.chk.has(idx), v = st.kind === 'stairs' || st.kind === 'elevator';
      const bg = v ? `F${st.fromFloor}→F${st.toFloor}` : (st.distance_m > 0 ? `${st.distance_m} m` : '');
      const mt = st.kind === 'corridor' ? `Floor ${st.fromFloor}${a ? ' · Highlighted on map' : ''}` : (v ? (st.kind === 'elevator' ? 'Step-free elevator' : 'Stairs') : '');
      return `<li>${B(`sc${a ? ' act' : ''}${c ? ' chk' : ''}${v ? ' v' : ''}${st.kind === 'arrive' ? ' a' : ''}`, 'nav-step-' + idx, 'ns',
        `<span class="si"${AH}>${c ? ico('M3.5 8.5l3 3 6-6.5', 2.2) : sIco(st)}</span>` +
        SP('sb', SP('st', E(st.text)) + (mt ? SP('sm2 tn', E(mt)) : '')) + (bg ? SP('sbg tn', E(bg)) : ''), ` aria-pressed="${c}"${DS(idx)}`)}</li>`;
    }).join('');

    app.innerHTML = vw(DV('k', `Navigator · from ${E(ND[pos].name)} (F${ND[pos].floor})`) + `<h1>To ${E(dest.name)}</h1>` +
      DV('meta', MP(route.distance_m + ' m') + MP('~' + route.minutes + ' min') + MP(fl.length + ' floor' + (fl.length > 1 ? 's' : '')) + (sf ? MP('Elevator only', 'acc') : '')) +
      sfSw('switch-stepfree-nav', 'Elevator only — excludes stairs') +
      DV('nsplit', SC('Route floor maps', maps, 'nm') + SC('Turn-by-turn directions', DV('km', 'Turn by turn · tap to highlight, tap again to check off') + `<ol class="steps">${list}</ol>` +
        cNote('Computed from schematic venue graph — verify and calibrate distances on site.') +
        DV('row mt16', Bt('b-r', 'btn-nav-arrive', 'ar', 'Arrived — update position', DN(did)) + Bt('', 'btn-nav-cancel', 'h', 'Cancel')))));
  }

  function rMap(f) {
    V(`Floor ${f} Map — TAPPA`);
    const line = lr(SN), pf = ND[pos].floor;
    const tabs = FL.map(n => TB('tab-floor-' + n, n === f, 'm', 'f', n, `${n === pf ? `<span class="ty"${AL('You are on this floor')}></span>` : ''}<span>Floor ${n}</span>${SP('tc', '(' + SN.filter(id => ND[id].floor === n).length + ')')}`)).join('');
    let pBar = '';
    if (sel && ND[sel]?.floor === f) {
      const pn = ND[sel], rt = sel === pos ? null : fr(pos, sel);
      pBar = `<div class="box" id="map-poi-bar" role="region"${AL('Selected place')}>${DV('fb mb8', `<div>${DV('k', `Selected · Floor ${pn.floor}`)}<h2>${E(pn.name)}${rt ? ` · ${rt.distance_m} m` : ' · Here'}</h2></div>` +
        B('pb scls', 'btn-poi-close', 'cp', '✕', AL('Dismiss selection')))}${DV('row', (sel !== pos ? Bt('b-r b-c', 'btn-poi-nav', 'np', `Navigate here${rt ? ` (${rt.distance_m} m)` : ''}`, DN(sel)) : '') + Bt('b-c', 'btn-poi-pos', 'p', 'I\u2019m here', DN(sel)))}</div>`;
    }
    app.innerHTML = vw(DV('k', `Building map · ${E(LN.name)}`) + '<h1>Follow the red line</h1>' +
      `<p class="sm">Full line computed leg by leg (<strong>${line ? `${line.distance_m} m · ~${line.minutes} min` : ''}</strong>). Tap any stop or amenity. You are at <strong>${E(ND[pos].name)}</strong> (F${pf}).</p>` +
      sfSw('switch-stepfree-map', line ? `Line total: ${line.distance_m} m (~${line.minutes} min)` : 'Elevator only') +
      `<div class="ftabs" role="tablist"${AL('Building floors')}>${tabs}</div>` +
      svgMap(f, { uid: `map-f${f}`, path: line?.path, cur: pos, sel, poiSel: true }) + pBar +
      DV('legend', SP('fc', SP('ll', '') + 'Computed route') + SP('fc', SP('ld', '') + 'You are here') + SP('fc', SP('lc', 'STAIRS') + SP('le', 'ELEV') + 'Floor cores')) +
      cNote(`${SCH}. Verify gallery locations and distances on site.`) +
      DV('row', Bt('b-r', 'btn-map-start', 's', 'Start the tour', DS(1)) + Bt('', 'btn-map-home', 'h', 'All stops')));
  }

  function rDone() {
    V('Tour Complete — TAPPA');
    const full = lr(SN), chips = qChips('done-dest', pos);
    app.innerHTML = vw(DV('k', `End of the line · ${E(LN.name)}`) + '<h1>You completed the line.</h1>' +
      `<p class="lead">From <em>${E(S[0].title)}</em> to <em>${E(S[tot - 1].title)}</em> — ${tot} stops routed live through the building.</p>` +
      DV('meta', MP(`${vis.size} of ${tot} visited`, 'acc') + (full ? MP(`${full.distance_m} m · ~${full.minutes} min`) : '') + MP(FL.length + ' floors')) +
      (chips ? SC('Where next', DV('k', `Where next · from ${E(ND[pos].name)}`) + DV('chips', chips), 'box') : '') +
      DV('row', Bt('b-r', 'btn-done-home', 'h', 'Back to the start') + Bt('', 'btn-done-map', 'm', 'See the route')) +
      DV('row', Bt('b-s', 'btn-done-reset', 'rv', 'Reset visited stops')));
  }

  function rTags() {
    V('Printable Test Tags — TAPPA');
    const base = L.href.split('#')[0];
    const items = tTab === 'stops'
      ? S.map((s, i) => ({ k: 's' + (i + 1), l: `TAPPA · STOP ${i + 1} · GALLERY ${s.gallery}`, t: s.title, h: '#s' + (i + 1) }))
      : G.destinations.map(id => ({ k: 'pos-' + id, l: `TAPPA · VENUE TAG · FLOOR ${ND[id].floor}`, t: ND[id].name, h: '#pos:' + id }));
    const cards = items.map((it, idx) => {
      const u = base + it.h;
      return `<article class="tag">${DV('tn2 tn', E(it.l))}${DV('tt', E(it.t))}<div class="tqr" id="qr-${idx}"></div>${DV('url', E(u))}` +
        DV('tacts noprint', B('pb b-r', 'btn-sim-' + E(it.k), 'sm', 'Simulate tap', ` data-h="${E(it.h)}"`) + B('pb b-s', 'btn-copy-' + E(it.k), 'cu', 'Copy URL', ` data-u="${E(u)}"`)) + '</article>';
    }).join('');
    app.innerHTML = vw(DV('k', 'Field test kit') + '<h1>Printable test tags</h1>' +
      '<p class="sm">Print and place these tags at entrances or galleries. Each QR encodes the exact NFC deep link — tapping sets position immediately.</p>' +
      `<div class="seg noprint" role="tablist"${AL('Tag category')}>${TB('btn-tags-stops', tTab === 'stops', 'tf', 'f', 'stops', `Line 1 Stops (${tot})`)}${TB('btn-tags-venue', tTab === 'venue', 'tf', 'f', 'venue', `Venue Tags (${G.destinations.length})`)}</div>` +
      DV('tgrid', cards) + DV('row noprint mt16', Bt('b-r', 'btn-tags-print', 'pr', 'Print sheet') + Bt('', 'btn-tags-back', 'h', 'Back to home')));
    const hasQR = typeof W.qrcode === 'function';
    items.forEach((it, idx) => {
      const sl = $('qr-' + idx); if (!sl) return;
      if (hasQR) { try { const q = W.qrcode(0, 'M'); q.addData(base + it.h); q.make(); sl.innerHTML = q.createSvgTag({ cellSize: 3, margin: 4, scalable: true }); return; } catch (_) {} }
      sl.innerHTML = DV('surf qroff', '<strong>QR Offline</strong>CDN unavailable — deep link ready below.');
    });
  }

  function rSheet() {
    const cn = ND[pos];
    const nr = near(pos).slice(0, 6).map(x => B('snb', 'sheet-near-' + E(x.id), 'sn', `<span>${E(x.n.name)}</span>${SP('snm tn', `${x.r.distance_m} m · ~${x.r.minutes} min · F${x.n.floor}`)}`, DN(x.id))).join('');
    const fls = FL.map(f => {
      const sfN = SN.filter(id => ND[id].floor === f), dfN = G.destinations.filter(id => ND[id]?.floor === f && !sfN.includes(id));
      const bs = sfN.map(id => B(`pb slb${id === pos ? ' cur' : ''}`, 'sheet-loc-' + E(id), 'ps', `Stop ${SI[id] + 1} · G.${E(S[SI[id]].gallery)}`, DN(id)))
        .concat(dfN.map(id => B(`pb slb${id === pos ? ' cur' : ''}`, 'sheet-loc-' + E(id), 'ps', E(ND[id].name), DN(id)))).join('');
      return DV('sfg', DV('km', 'Floor ' + f) + DV('sg', bs));
    }).join('');
    sBd.innerHTML = DV('box', DV('k', `Current position · Floor ${cn.floor}`) + `<h2>${E(cn.name)}</h2>` + DV('sm', 'Knows where you are only when you tap — no GPS, no tracking.')) +
      sfSw('switch-stepfree-sheet', 'Applies to every map and route') +
      DV('ssec', '<h3>Nearest places from here</h3>' + DV('snl', nr)) +
      DV('ssec', '<h3>I\u2019m at… (simulate tag tap)</h3>' + fls);
  }

  const oSh = tr => { lTr = tr || D.activeElement; sOp = true; rSheet(); bg.forEach(x => { if (x) x.inert = true; }); bd.hidden = sh.hidden = false; wf.setAttribute('aria-expanded', 'true'); cBt.focus(); };
  const cSh = nf => { if (!sOp) return; sOp = false; bg.forEach(x => { if (x) x.inert = false; }); bd.hidden = sh.hidden = true; wf.setAttribute('aria-expanded', 'false'); if (!nf && lTr?.focus) lTr.focus(); };

  function cFb(u) {
    try {
      const ta = D.createElement('textarea');
      ta.value = u; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
      D.body.appendChild(ta); ta.select();
      const ok = !!(D.execCommand && D.execCommand('copy'));
      ta.remove(); return ok;
    } catch (_) { return false; }
  }
  const cTxt = u => navigator.clipboard?.writeText ? navigator.clipboard.writeText(u).then(() => true, () => cFb(u)) : Promise.resolve(cFb(u));

  function render(o) {
    const h = nH(L.hash);
    if (h === '#app' && app.innerHTML) { app.focus(); return; }
    if (o?.ev && h === lH) return;
    lH = h;
    const inP = o?.top === false, fid = inP ? D.activeElement?.id : null;
    an = !inP || !!o?.init;
    const ms = h.match(/^#s(\d+)$/), mm = h.match(/^#map(\d+)$/), mn = h.match(/^#nav:([A-Za-z0-9-]+)$/), mp = h.match(/^#pos:([A-Za-z0-9-]+)$/);
    if (h === '#tags') { updH(); rTags(); }
    else if (h === '#done') { updH(); rDone(); }
    else if (mm && FL.includes(+mm[1])) { updH(); rMap(+mm[1]); }
    else if (mn && ND[mn[1]]) { updH(); rNav(mn[1]); }
    else if (mp && ND[mp[1]]) { pos = mp[1]; if (SI[pos] !== undefined) mkV(SI[pos] + 1); updH(); say(`Position set to ${ND[pos].name}, Floor ${ND[pos].floor}`); rHome(); }
    else if (ms && +ms[1] >= 1 && +ms[1] <= tot) { const n = +ms[1]; pos = SN[n - 1]; mkV(n); updH(); rStop(n - 1); }
    else { updH(); rHome(); }
    if (fid) $(fid)?.focus({ preventScroll: true });
    if (!inP) W.scrollTo(0, 0);
  }

  const ACT = M({
    s: el => tapS(+el.dataset.s), h: () => go(''),
    m: el => { sel = null; go('#map' + (+el.dataset.f || ND[pos].floor)); },
    t: () => go('#tags'), d: () => go('#done'), sf: () => setSF(!sf),
    np: el => { if (ND[el.dataset.n]) go('#nav:' + el.dataset.n); },
    sp: el => { sel = sel === el.dataset.n ? null : el.dataset.n; render({ top: false }); },
    cp: () => { sel = null; render({ top: false }); },
    p: el => setP(el.dataset.n, true),
    ar: el => { const id = el.dataset.n; if (ND[id]) { pos = id; if (SI[id] !== undefined) mkV(SI[id] + 1); updH(); say('Arrived at ' + ND[id].name); } go(''); },
    ns: el => { const i = +el.dataset.s; if (navS.act === i) navS.chk.has(i) ? navS.chk.delete(i) : navS.chk.add(i); else navS.act = i; render({ top: false }); },
    sh: el => oSh(el),
    ps: el => {
      const id = el.dataset.n;
      if (!ND[id]) { cSh(); return; }
      if (SI[id] !== undefined) { cSh(true); go('#s' + (SI[id] + 1)); return; }
      const h = nH(L.hash);
      if (h.startsWith('#s') || h.startsWith('#pos:')) { cSh(true); go('#pos:' + id); return; }
      cSh(); setP(id, true);
    },
    sn: el => { const id = el.dataset.n; cSh(true); if (ND[id]) go('#nav:' + id); },
    tf: el => { tTab = el.dataset.f || 'stops'; render({ top: false }); },
    sm: el => go(el.dataset.h),
    cu: el => { cTxt(el.dataset.u).then(ok => { el.textContent = ok ? 'Copied ✓' : 'Copy failed'; setTimeout(() => { el.textContent = 'Copy URL'; }, 1400); }); },
    pr: () => W.print(),
    rv: () => { vis = new Set(); svV(); say('Visited stops cleared'); render({ top: false }); }
  });

  const run = t => { const el = t.closest('[data-a]'); if (el && ACT[el.dataset.a]) ACT[el.dataset.a](el); };
  D.addEventListener('click', e => {
    if (e.target.closest('#skip-to-main')) { e.preventDefault(); cSh(); app.focus(); return; }
    if (e.target.closest('#brand-home')) { e.preventDefault(); cSh(true); go(''); return; }
    if (e.target.closest('#btn-wayfinder')) { sOp ? cSh() : oSh(wf); return; }
    if (e.target.closest('#btn-sheet-close') || e.target === bd) { cSh(); return; }
    run(e.target);
  });
  D.addEventListener('keydown', e => {
    if (e.key === 'Escape' && sOp) { e.preventDefault(); cSh(); return; }
    if (e.key === 'Tab' && sOp) {
      const fs = [...sh.querySelectorAll('button:not([disabled]),[href],[tabindex]:not([tabindex="-1"])')].filter(x => x.offsetParent !== null);
      if (fs.length) {
        const a = fs[0], z = fs[fs.length - 1];
        if (e.shiftKey && (D.activeElement === a || !sh.contains(D.activeElement))) { e.preventDefault(); z.focus(); }
        else if (!e.shiftKey && (D.activeElement === z || !sh.contains(D.activeElement))) { e.preventDefault(); a.focus(); }
      }
      return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && e.target?.getAttribute?.('role') === 'button') { e.preventDefault(); run(e.target); }
  });
  W.addEventListener('hashchange', () => { cSh(true); render({ top: true, ev: true }); });
  W.addEventListener('popstate', () => { cSh(true); render({ top: true, ev: true }); });

  rFoot();
  render({ top: false, init: true });
})();

